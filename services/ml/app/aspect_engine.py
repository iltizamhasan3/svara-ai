"""Domain-agnostic aspect discovery (adaptive clustering + c-TF-IDF) and semantic assignment."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass

import numpy as np
from sklearn.cluster import AgglomerativeClustering, HDBSCAN
from sklearn.decomposition import PCA
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.metrics import silhouette_score

from app.embedding_engine import EmbeddingEncoder
from app.preprocessing import normalize_for_model, normalize_text
from app.schemas import (
    AnalysisUnitPayload,
    CandidateAspectPayload,
    ConfirmedAspectInput,
    DiscoverAspectsResponse,
    FeedbackRowInput,
    UnitInput,
)
from app.segmentation import segment_text

UNASSIGNED_ASPECT_ID = "unassigned"
UNASSIGNED_ASPECT_NAME = "Umum / Lainnya"

# Indonesian functional words and generic sentiment modifiers filtered out of aspect keywords
# so c-TF-IDF highlights concrete domain entities/aspects (e.g., toilet, parkir, otp, pelayanan).
INDONESIAN_STOPWORDS: frozenset[str] = frozenset(
    {
        "ada", "adalah", "agar", "aja", "akan", "aku", "amat", "anda", "antar", "antara",
        "apa", "apakah", "apalagi", "atau", "bagaimana", "bagi", "bagus", "bahwa", "baik",
        "bakal", "banget", "banyak", "baru", "bawah", "beberapa", "begini", "begitu", "belum",
        "benar", "berapa", "beri", "bersama", "besar", "biasa", "bikin", "bila", "bisa", "boleh",
        "buat", "bukan", "buruk", "cara", "cepat", "cukup", "cuma", "dalam", "dan", "dapat",
        "dari", "daripada", "datang", "dekat", "demi", "dengan", "depan", "di", "dia", "dimana",
        "disini", "disitu", "dong", "dulu", "enak", "enggak", "gak", "gimana", "gitu", "habis",
        "hal", "hampir", "hanya", "harus", "hingga", "ia", "ini", "itu", "jadi", "jangan",
        "jarang", "jauh", "jelek", "jika", "juga", "kadang", "kalau", "kali", "kami", "kamu",
        "kan", "kapan", "karena", "kasih", "kata", "kayak", "ke", "kecewa", "kecil", "keluar",
        "kembali", "kemudian", "kenapa", "kepada", "ketika", "khusus", "kira", "kita", "kok",
        "kurang", "lagi", "lain", "lainnya", "lalu", "lama", "lambat", "langsung", "lebih",
        "lewat", "lihat", "lumayan", "maaf", "maka", "makin", "malah", "mana", "mantap", "mari",
        "masih", "masing", "masuk", "mau", "memang", "membuat", "mengecewakan", "memuaskan",
        "menjadi", "menurut", "mereka", "meski", "meskipun", "minta", "mungkin", "mulai",
        "namun", "nanti", "nih", "nya", "nyaman", "oke", "oleh", "orang", "pada", "padahal",
        "pagi", "pakai", "paling", "parah", "pas", "pasti", "per", "perlu", "pernah", "pun",
        "punya", "ramah", "rasa", "rasanya", "saat", "saja", "sama", "sambil", "sampai", "sana",
        "sangat", "satu", "saya", "sebab", "sebagai", "sebelum", "sebenarnya", "secara",
        "sedang", "sedangkan", "sedikit", "segera", "sehingga", "sejak", "sekali", "sekarang",
        "sekitar", "selain", "selalu", "selama", "seluruh", "semakin", "sementara", "semoga",
        "semua", "sendiri", "seperti", "sering", "serta", "sesuai", "setelah", "setiap", "siap",
        "sih", "sini", "situ", "soalnya", "sore", "standar", "sudah", "sulit", "supaya", "susah",
        "tadi", "tahun", "tahu", "tak", "tanpa", "tapi", "telah", "teman", "tempat", "tengah",
        "tentang", "tentu", "terasa", "terima", "terjadi", "terlalu", "terlihat", "termasuk",
        "ternyata", "tersedia", "tersebut", "terus", "tetap", "tetapi", "tidak", "tiba", "tinggal",
        "tolong", "tuh", "untuk", "udah", "umum", "waktu", "walaupun", "ya", "yah", "yaitu",
        "yakni", "yang",
    }
)


@dataclass(frozen=True)
class AspectAssignment:
    unit_id: str
    aspect_id: str
    aspect_name: str
    similarity: float


def _format_aspect_name(keywords: list[str], fallback_index: int) -> str:
    if not keywords:
        return f"Aspek {fallback_index}"

    chosen: list[str] = []
    seen_words: set[str] = set()
    for kw in keywords:
        tokens = [t for t in re.split(r"\s+", kw.strip()) if t]
        if not tokens:
            continue
        if any(t.casefold() in seen_words for t in tokens):
            continue
        chosen.append(" ".join(t.capitalize() for t in tokens))
        seen_words.update(t.casefold() for t in tokens)
        if len(chosen) == 2:
            break
    return " & ".join(chosen) if chosen else f"Aspek {fallback_index}"


def _extract_ctfidf_keywords(
    cluster_docs: dict[int, list[str]],
    top_n: int = 5,
) -> dict[int, list[str]]:
    cluster_ids = sorted(cluster_docs.keys())
    joined_docs = [" ".join(cluster_docs[cid]) for cid in cluster_ids]
    if not any(doc.strip() for doc in joined_docs):
        return {cid: [] for cid in cluster_ids}

    vectorizer = CountVectorizer(
        ngram_range=(1, 2),
        stop_words=list(INDONESIAN_STOPWORDS),
        token_pattern=r"(?u)\b[a-zA-Z]{2,}\b",
        min_df=1,
    )
    try:
        tf_matrix = vectorizer.fit_transform(joined_docs).toarray().astype(np.float64)
        vocab = vectorizer.get_feature_names_out()
    except ValueError:
        return {cid: [] for cid in cluster_ids}

    if tf_matrix.shape[1] == 0:
        return {cid: [] for cid in cluster_ids}

    # Class-based TF-IDF: normalize TF per cluster, weight by log(1 + avg_words / total_term_freq)
    row_sums = np.clip(tf_matrix.sum(axis=1, keepdims=True), a_min=1.0, a_max=None)
    tf = tf_matrix / row_sums
    total_term_freq = np.clip(tf_matrix.sum(axis=0), a_min=1.0, a_max=None)
    avg_words_per_class = float(np.mean(row_sums))
    idf = np.log(1.0 + avg_words_per_class / total_term_freq)
    ctfidf = tf * idf

    keywords_by_cluster: dict[int, list[str]] = {}
    for row_idx, cid in enumerate(cluster_ids):
        scores = ctfidf[row_idx]
        top_indices = np.argsort(scores)[::-1]
        picked: list[str] = []
        for feat_idx in top_indices:
            if scores[feat_idx] <= 0:
                break
            term = str(vocab[feat_idx])
            # Avoid redundant unigram if already contained in a higher-ranked bigram
            if any(term in existing.split() for existing in picked):
                continue
            picked.append(term)
            if len(picked) >= top_n:
                break
        keywords_by_cluster[cid] = picked
    return keywords_by_cluster


class AspectEngine:
    """Domain-agnostic aspect discovery and post-review semantic assignment."""

    def __init__(self, embedding_engine: EmbeddingEncoder) -> None:
        self.embedding_engine = embedding_engine

    def _cluster_embeddings(
        self,
        vectors: np.ndarray,
        min_aspects: int,
        max_aspects: int,
    ) -> tuple[np.ndarray, str]:
        n = vectors.shape[0]
        if n <= 2:
            return np.zeros(n, dtype=int), "single_cluster"

        eff_max = min(max_aspects, n - 1)
        eff_min = min(min_aspects, eff_max)

        # Path 1: PCA + sklearn HDBSCAN for larger corpora (>= 40 units)
        if n >= 40:
            n_comp = min(15, n - 1, vectors.shape[1])
            reduced = PCA(n_components=n_comp, random_state=42).fit_transform(vectors)
            min_cluster_size = max(5, n // 18)
            hdb = HDBSCAN(min_cluster_size=min_cluster_size, min_samples=3)
            labels = hdb.fit_predict(reduced)
            unique_clusters = sorted(c for c in set(labels.tolist()) if c != -1)
            outlier_ratio = float(np.mean(labels == -1))
            if 2 <= len(unique_clusters) <= max_aspects and outlier_ratio <= 0.45:
                # Reassign soft outliers to nearest centroid if close enough
                centroids = {}
                for cid in unique_clusters:
                    cvec = np.mean(vectors[labels == cid], axis=0)
                    centroids[cid] = cvec / max(float(np.linalg.norm(cvec)), 1e-9)
                for idx in np.where(labels == -1)[0]:
                    best_cid = max(unique_clusters, key=lambda c: float(np.dot(vectors[idx], centroids[c])))
                    if float(np.dot(vectors[idx], centroids[best_cid])) >= 0.30:
                        labels[idx] = best_cid
                return labels, "pca_hdbscan"

        # Path 2: Adaptive Agglomerative Clustering with Cosine Silhouette selection
        best_labels: np.ndarray | None = None
        best_score = -2.0
        for k in range(max(2, eff_min), max(2, eff_max) + 1):
            if k >= n:
                break
            model = AgglomerativeClustering(n_clusters=k, metric="cosine", linkage="average")
            cand_labels = model.fit_predict(vectors)
            if len(set(cand_labels.tolist())) < 2:
                continue
            score = float(silhouette_score(vectors, cand_labels, metric="cosine"))
            if score > best_score:
                best_score = score
                best_labels = cand_labels

        if best_labels is None:
            return np.zeros(n, dtype=int), "single_cluster"
        return best_labels, "agglomerative_cosine"

    def discover_aspects(
        self,
        rows: list[FeedbackRowInput],
        *,
        min_aspects: int = 3,
        max_aspects: int = 8,
    ) -> DiscoverAspectsResponse:
        units: list[AnalysisUnitPayload] = []
        for row in rows:
            cleaned_for_seg = normalize_for_model(row.text) or normalize_text(row.text)
            clauses = segment_text(cleaned_for_seg, split_clauses=True)
            if not clauses:
                continue
            for unit_idx, clause in enumerate(clauses, start=1):
                norm_clause = normalize_for_model(clause) or clause
                if not norm_clause:
                    continue
                units.append(
                    AnalysisUnitPayload(
                        unit_id=f"r{row.source_row_number}_u{unit_idx}",
                        source_row_number=row.source_row_number,
                        unit_index=unit_idx,
                        text=clause,
                        normalized_text=norm_clause,
                    )
                )

        if not units:
            return DiscoverAspectsResponse(
                units=[],
                candidate_aspects=[],
                total_rows=len(rows),
                valid_units=0,
                clustering_method="empty",
            )

        vectors = self.embedding_engine.encode([u.normalized_text for u in units])
        labels, method = self._cluster_embeddings(vectors, min_aspects=min_aspects, max_aspects=max_aspects)

        cluster_unit_indices: dict[int, list[int]] = defaultdict(list)
        for idx, cid in enumerate(labels.tolist()):
            if cid == -1:
                continue
            cluster_unit_indices[cid].append(idx)

        if not cluster_unit_indices:
            cluster_unit_indices[0] = list(range(len(units)))

        cluster_docs = {
            cid: [units[i].normalized_text for i in idxs]
            for cid, idxs in cluster_unit_indices.items()
        }
        keywords_map = _extract_ctfidf_keywords(cluster_docs, top_n=5)

        candidates: list[CandidateAspectPayload] = []
        for order_idx, (cid, idxs) in enumerate(
            sorted(cluster_unit_indices.items(), key=lambda item: len(item[1]), reverse=True),
            start=1,
        ):
            c_vecs = vectors[idxs]
            centroid = np.mean(c_vecs, axis=0)
            centroid = centroid / max(float(np.linalg.norm(centroid)), 1e-9)
            sims = c_vecs @ centroid
            top_local = np.argsort(sims)[::-1][:3]
            sample_texts = [units[idxs[int(pos)]].text for pos in top_local]
            keywords = keywords_map.get(cid, [])
            name = _format_aspect_name(keywords, fallback_index=order_idx)
            candidates.append(
                CandidateAspectPayload(
                    aspect_key=f"aspect_{order_idx}",
                    name=name,
                    keywords=keywords,
                    sample_texts=sample_texts,
                    unit_count=len(idxs),
                    unit_ids=[units[i].unit_id for i in idxs],
                )
            )

        return DiscoverAspectsResponse(
            units=units,
            candidate_aspects=candidates,
            total_rows=len(rows),
            valid_units=len(units),
            clustering_method=method,
        )

    def assign_aspects(
        self,
        units: list[UnitInput],
        confirmed_aspects: list[ConfirmedAspectInput],
        *,
        similarity_threshold: float = 0.25,
    ) -> list[AspectAssignment]:
        if not units:
            return []
        if not confirmed_aspects:
            return [
                AspectAssignment(
                    unit_id=u.unit_id,
                    aspect_id=UNASSIGNED_ASPECT_ID,
                    aspect_name=UNASSIGNED_ASPECT_NAME,
                    similarity=0.0,
                )
                for u in units
            ]

        aspect_profiles = [
            f"{aspect.name}. {', '.join(aspect.keywords)}" if aspect.keywords else aspect.name
            for aspect in confirmed_aspects
        ]
        unit_vecs = self.embedding_engine.encode([u.text for u in units])
        aspect_vecs = self.embedding_engine.encode(aspect_profiles)
        sim_matrix = unit_vecs @ aspect_vecs.T

        assignments: list[AspectAssignment] = []
        for idx, unit in enumerate(units):
            row_sims = sim_matrix[idx]
            best_idx = int(np.argmax(row_sims))
            best_sim = float(row_sims[best_idx])
            if best_sim < similarity_threshold:
                assignments.append(
                    AspectAssignment(
                        unit_id=unit.unit_id,
                        aspect_id=UNASSIGNED_ASPECT_ID,
                        aspect_name=UNASSIGNED_ASPECT_NAME,
                        similarity=round(best_sim, 4),
                    )
                )
            else:
                target = confirmed_aspects[best_idx]
                assignments.append(
                    AspectAssignment(
                        unit_id=unit.unit_id,
                        aspect_id=target.id,
                        aspect_name=target.name,
                        similarity=round(best_sim, 4),
                    )
                )
        return assignments
