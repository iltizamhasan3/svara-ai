package service

import (
	"sync"
	"time"
)

type ProgressEvent struct {
	SessionID    string `json:"session_id"`
	Status       string `json:"status"`
	Progress     int    `json:"progress"`
	Stage        string `json:"stage"`
	Message      string `json:"message,omitempty"`
	ErrorMessage string `json:"error_message,omitempty"`
	Timestamp    string `json:"timestamp"`
}

type EventBroker struct {
	mu          sync.RWMutex
	subscribers map[string]map[chan ProgressEvent]struct{}
}

func NewEventBroker() *EventBroker {
	return &EventBroker{
		subscribers: make(map[string]map[chan ProgressEvent]struct{}),
	}
}

func (b *EventBroker) Subscribe(sessionID string) (<-chan ProgressEvent, func()) {
	ch := make(chan ProgressEvent, 16)
	b.mu.Lock()
	if _, ok := b.subscribers[sessionID]; !ok {
		b.subscribers[sessionID] = make(map[chan ProgressEvent]struct{})
	}
	b.subscribers[sessionID][ch] = struct{}{}
	b.mu.Unlock()

	unsub := func() {
		b.mu.Lock()
		if subs, ok := b.subscribers[sessionID]; ok {
			delete(subs, ch)
			if len(subs) == 0 {
				delete(b.subscribers, sessionID)
			}
		}
		b.mu.Unlock()
	}
	return ch, unsub
}

func (b *EventBroker) Publish(evt ProgressEvent) {
	if evt.Timestamp == "" {
		evt.Timestamp = time.Now().UTC().Format(time.RFC3339)
	}
	b.mu.RLock()
	subs := b.subscribers[evt.SessionID]
	for ch := range subs {
		select {
		case ch <- evt:
		default:
			// Drop oldest buffered event if subscriber is slow.
		}
	}
	b.mu.RUnlock()
}
