"""Domain-agnostic aspect discovery (hybrid semantic-lexical Ward + spherical refinement + c-TF-IDF)
and multi-prototype semantic-lexical assignment."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass

import numpy as np
from sklearn.cluster import AgglomerativeClustering
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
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

LABEL_STOPWORDS: frozenset[str] = INDONESIAN_STOPWORDS | frozenset(
    {
        "menit", "jam", "hari", "pukul", "detik", "minggu", "bulan", "kemarin", "besok", "malam", "siang",
        "mudah", "susah", "sulit", "ribet", "gampang", "bermanfaat", "membantu", "berguna", "keren", "mantul",
        "mohon", "tolong", "terimakasih", "makasih", "terima", "kasih", "bintang", "rating", "skor",
        "sangat", "banget", "sekali", "agak", "cukup", "lumayan", "parah", "kacau", "bagus", "jelek",
        "buruk", "baik", "ramah", "cepat", "lambat", "lama", "panas", "dingin", "segar", "empuk", "asin",
        "manis", "pedas", "gurih", "renyah", "lembut", "alot", "lengket", "kotor", "basah", "bau", "apek",
        "sempit", "luas", "penuh", "ramai", "sepi", "berisik", "tenang", "hangat", "estetik", "rapi",
        "strategis", "mahal", "murah", "hemat", "terjangkau", "gratis", "jelas", "lancar", "gagal", "error",
        "muter", "lemot", "lelet", "down", "mati", "rusak", "hilang", "habis", "kosong", "kurang", "lebih",
        "pas", "cocok", "sesuai", "standar", "biasa", "lengkap", "variatif", "menarik", "aman", "nyaman",
        "sejuk", "bersahabat", "sopan", "cuek", "sabar", "cekatan", "salah", "dibandingkan", "tiap", "muncul",
        "bantu", "overall", "selebihnya", "biasanya", "tingkat", "dibeda", "memudahkan", "mengantar",
        "menampilkan", "dibersihkan", "up", "no", "tujuh", "sepuluh", "empat", "dua", "tiga", "lima", "enam",
        "delapan", "sembilan", "pertama", "kedua", "puluh", "pengunjung", "tamu", "pelanggan", "user",
        "pengguna", "pihak", "bagian", "dekat", "sekitar", "keluar", "masuk", "datang", "pulang", "pergi",
        "berkunjung", "dibayar", "dibuat", "ditemukan", "dikirim", "dibalas", "diangkat", "disiapkan",
        "dipanggil", "terbuka", "tertutup", "berfungsi", "berjalan", "berlangsung", "buka", "tutup",
        "akhir", "pekan", "awal", "bersih", "tepat", "utama", "merusak", "ditaruh", "kena", "ulang",
        "mendadak",
    }
)

_COMPOUND_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bwi[\s-]+fi\b", re.IGNORECASE), "wifi"),
    (re.compile(r"\be[\s-]+ktp\b", re.IGNORECASE), "ektp"),
    (re.compile(r"\be[\s-]+ticketing\b", re.IGNORECASE), "eticketing"),
    (re.compile(r"\bcheck[\s-]+in\b", re.IGNORECASE), "checkin"),
    (re.compile(r"\bcheck[\s-]+out\b", re.IGNORECASE), "checkout"),
    (re.compile(r"\bpick[\s-]+up\b", re.IGNORECASE), "pickup"),
    (re.compile(r"\bnon[\s-]+tunai\b", re.IGNORECASE), "nontunai"),
]

_PROTECTED_NYA_WORDS: frozenset[str] = frozenset(
    {
        "hanya", "tanya", "punya", "dunia", "nyaman", "nyata", "lainnya", "semuanya",
        "biasanya", "sebenarnya", "sebelumnya", "setelahnya", "akhirnya", "selebihnya",
    }
)


def _normalize_for_keywords(text: str) -> str:
    """Normalize common compounds and safely strip Indonesian possessive '-nya' for keyword quality."""
    out = text.lower()
    for pattern, repl in _COMPOUND_PATTERNS:
        out = pattern.sub(repl, out)

    def _strip_nya(match: re.Match[str]) -> str:
        word = match.group(0)
        if len(word) >= 6 and word.endswith("nya") and word not in _PROTECTED_NYA_WORDS:
            stem = word[:-3]
            if len(stem) >= 4:
                return stem
        return word

    return re.sub(r"\b[a-z]+\b", _strip_nya, out)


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
        formatted = []
        for t in tokens:
            if t.lower() in {"ac", "tv", "cs", "hp", "qr", "qris", "otp", "krs", "wifi", "nik", "jmo", "siakad", "krl", "ektp", "pin", "atm", "sms", "ui", "ux", "jkn"}:
                formatted.append("Wi-Fi" if t.lower() == "wifi" else t.upper())
            else:
                formatted.append(t.capitalize())
        chosen.append(" ".join(formatted))
        seen_words.update(t.casefold() for t in tokens)
        if len(chosen) == 2:
            break
    return " & ".join(chosen) if chosen else f"Aspek {fallback_index}"


def _extract_ctfidf_keywords(
    cluster_docs: dict[int, list[str]],
    top_n: int = 5,
) -> dict[int, list[str]]:
    cluster_ids = sorted(cluster_docs.keys())
    norm_cluster_docs = {
        cid: [_normalize_for_keywords(doc) for doc in cluster_docs[cid]]
        for cid in cluster_ids
    }
    joined_docs = [" ".join(norm_cluster_docs[cid]) for cid in cluster_ids]
    if not any(doc.strip() for doc in joined_docs):
        return {cid: [] for cid in cluster_ids}

    vectorizer = CountVectorizer(
        ngram_range=(1, 2),
        stop_words=list(LABEL_STOPWORDS),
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

    # Document frequency within each cluster to prevent one-off typos/singletons becoming aspect titles
    doc_freq_in_cluster: dict[int, dict[str, int]] = {}
    for cid in cluster_ids:
        df_c: dict[str, int] = defaultdict(int)
        for doc in norm_cluster_docs[cid]:
            words = re.findall(r"\b[a-zA-Z]{2,}\b", doc)
            unigrams = set(words)
            bigrams = {f"{words[i]} {words[i + 1]}" for i in range(len(words) - 1)}
            for term in unigrams | bigrams:
                df_c[term] += 1
        doc_freq_in_cluster[cid] = df_c

    row_sums = np.clip(tf_matrix.sum(axis=1, keepdims=True), a_min=1.0, a_max=None)
    tf = tf_matrix / row_sums
    total_term_freq = np.clip(tf_matrix.sum(axis=0), a_min=1.0, a_max=None)
    avg_words_per_class = float(np.mean(row_sums))
    idf = np.log(1.0 + avg_words_per_class / total_term_freq)
    ctfidf = tf * idf

    keywords_by_cluster: dict[int, list[str]] = {}
    for row_idx, cid in enumerate(cluster_ids):
        n_docs = len(norm_cluster_docs[cid])
        min_doc_hits = 2 if n_docs >= 4 else 1
        scores = ctfidf[row_idx]
        top_indices = np.argsort(scores)[::-1]
        picked: list[str] = []

        for feat_idx in top_indices:
            if scores[feat_idx] <= 0:
                break
            term = str(vocab[feat_idx])
            if doc_freq_in_cluster[cid].get(term, 0) < min_doc_hits:
                continue
            if any(term in existing.split() or existing in term.split() for existing in picked):
                continue
            picked.append(term)
            if len(picked) >= top_n:
                break

        if len(picked) < 2:
            for feat_idx in top_indices:
                if scores[feat_idx] <= 0:
                    break
                term = str(vocab[feat_idx])
                if term in picked or any(
                    term in existing.split() or existing in term.split() for existing in picked
                ):
                    continue
                picked.append(term)
                if len(picked) >= top_n:
                    break

        keywords_by_cluster[cid] = picked
    return keywords_by_cluster


class AspectEngine:
    """Domain-agnostic aspect discovery and post-review multi-prototype assignment."""

    def __init__(self, embedding_engine: EmbeddingEncoder) -> None:
        self.embedding_engine = embedding_engine

    def _cluster_embeddings(
        self,
        vectors: np.ndarray,
        texts: list[str],
        min_aspects: int,
        max_aspects: int,
    ) -> tuple[np.ndarray, str]:
        n = vectors.shape[0]
        if n <= 2:
            return np.zeros(n, dtype=int), "single_cluster"

        eff_max = min(max_aspects, max(2, n // 5))
        eff_min = min(max(min_aspects, 4 if n >= 35 else min_aspects), eff_max)
        if eff_max < 2:
            return np.zeros(n, dtype=int), "single_cluster"

        # Hybrid semantic (MiniLM) + lexical (TF-IDF + SVD) normalized representation
        norm_texts = [_normalize_for_keywords(t) for t in texts]
        hybrid = vectors
        try:
            tfidf = TfidfVectorizer(
                ngram_range=(1, 2),
                stop_words=list(INDONESIAN_STOPWORDS),
                token_pattern=r"(?u)\b[a-zA-Z]{2,}\b",
                min_df=2 if n >= 20 else 1,
                max_df=0.75,
                sublinear_tf=True,
            )
            x_lex = tfidf.fit_transform(norm_texts)
            if x_lex.shape[1] >= 4:
                n_svd = min(24, x_lex.shape[1] - 1, n - 1)
                if n_svd >= 2:
                    lex_dense = TruncatedSVD(n_components=n_svd, random_state=42).fit_transform(x_lex)
                    lex_norms = np.clip(np.linalg.norm(lex_dense, axis=1, keepdims=True), 1e-9, None)
                    lex_dense = lex_dense / lex_norms
                    combined = np.hstack([vectors * 0.80, lex_dense * 0.60])
                    comb_norms = np.clip(np.linalg.norm(combined, axis=1, keepdims=True), 1e-9, None)
                    hybrid = (combined / comb_norms).astype(np.float32)
        except ValueError:
            hybrid = vectors

        best_labels: np.ndarray | None = None
        best_obj = -999.0
        min_allowed = max(3, int(round(0.05 * n)))

        for k in range(max(2, eff_min), eff_max + 1):
            if k >= n:
                break
            labels = AgglomerativeClustering(n_clusters=k, linkage="ward").fit_predict(hybrid)
            # Spherical centroid refinement (3 iterations)
            for _ in range(3):
                centroids = np.vstack([hybrid[labels == c].mean(axis=0) for c in range(k)])
                c_norms = np.clip(np.linalg.norm(centroids, axis=1, keepdims=True), 1e-9, None)
                centroids = centroids / c_norms
                refined = np.argmax(hybrid @ centroids.T, axis=1)
                if len(set(refined.tolist())) == k:
                    labels = refined

            if len(set(labels.tolist())) < 2:
                continue

            counts = np.bincount(labels, minlength=k)
            sil = float(silhouette_score(hybrid, labels, metric="cosine"))
            tiny_pen = 0.08 * int(np.sum(counts < min_allowed))
            dom_ratio = float(counts.max()) / n
            dom_pen = max(0.0, dom_ratio - 0.42) * 0.45
            k_bonus = 0.012 * min(k, 6)
            obj = sil - tiny_pen - dom_pen + k_bonus
            if obj > best_obj:
                best_obj = obj
                best_labels = labels

        if best_labels is None:
            return np.zeros(n, dtype=int), "single_cluster"
        return best_labels, "hybrid_ward_spherical"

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

        norm_texts = [u.normalized_text for u in units]
        vectors = self.embedding_engine.encode(norm_texts)
        labels, method = self._cluster_embeddings(
            vectors,
            norm_texts,
            min_aspects=min_aspects,
            max_aspects=max_aspects,
        )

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
            top_local = np.argsort(sims)[::-1][:4]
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
        similarity_threshold: float = 0.22,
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

        n_units = len(units)
        n_aspects = len(confirmed_aspects)
        unit_texts = [u.text for u in units]
        unit_norm_texts = [_normalize_for_keywords(t) for t in unit_texts]
        unit_word_sets = [set(re.findall(r"\b[a-zA-Z]{2,}\b", t)) for t in unit_norm_texts]
        unit_vecs = self.embedding_engine.encode(unit_texts)

        scores = np.zeros((n_units, n_aspects), dtype=np.float32)

        for col_idx, aspect in enumerate(confirmed_aspects):
            prof_text = (
                f"{aspect.name}. {', '.join(aspect.keywords)}"
                if aspect.keywords
                else aspect.name
            )
            prof_vec = self.embedding_engine.encode([prof_text])[0]
            prof_sim = unit_vecs @ prof_vec

            title_parts = [p.strip() for p in re.split(r"[&,/]+", aspect.name) if p.strip()]
            kw_terms = list(dict.fromkeys(title_parts + list(aspect.keywords)))
            if kw_terms:
                kw_vecs = self.embedding_engine.encode(kw_terms)
                kw_sim = np.max(unit_vecs @ kw_vecs.T, axis=1)
            else:
                kw_sim = prof_sim

            valid_samples = [s.strip() for s in aspect.sample_texts if s and s.strip()]
            if valid_samples:
                samp_vecs = self.embedding_engine.encode(valid_samples)
                samp_cent = np.mean(samp_vecs, axis=0)
                samp_cent = samp_cent / max(float(np.linalg.norm(samp_cent)), 1e-9)
                samp_sim = unit_vecs @ samp_cent
                sem_score = 0.40 * prof_sim + 0.25 * kw_sim + 0.35 * samp_sim
            else:
                sem_score = 0.55 * prof_sim + 0.45 * kw_sim

            lex_tokens: set[str] = set()
            for term in kw_terms:
                norm_term = _normalize_for_keywords(term)
                for tok in re.findall(r"\b[a-zA-Z]{2,}\b", norm_term):
                    if tok not in INDONESIAN_STOPWORDS:
                        lex_tokens.add(tok)

            lex_boost = np.zeros(n_units, dtype=np.float32)
            if lex_tokens:
                for row_idx in range(n_units):
                    words = unit_word_sets[row_idx]
                    txt = unit_norm_texts[row_idx]
                    hits = sum(
                        1
                        for tok in lex_tokens
                        if tok in words or (len(tok) >= 4 and tok in txt)
                    )
                    if hits > 0:
                        lex_boost[row_idx] = min(0.24, 0.14 * hits)

            scores[:, col_idx] = np.clip(sem_score + lex_boost, 0.0, 1.0)

        assignments: list[AspectAssignment] = []
        for idx, unit in enumerate(units):
            row_sims = scores[idx]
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
