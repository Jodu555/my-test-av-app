type Listener = (payload: unknown) => void;

const listeners = new Map<string, Set<Listener>>();

export function publishSocketBus(event: string, payload?: unknown): void {
	const set = listeners.get(event);
	if (!set) return;
	for (const listener of set) {
		try {
			listener(payload);
		} catch (error) {
			console.warn('Socket bus listener failed', error);
		}
	}
}

export function subscribeSocketBus(event: string, listener: Listener): () => void {
	let set = listeners.get(event);
	if (!set) {
		set = new Set();
		listeners.set(event, set);
	}
	set.add(listener);
	return () => {
		set?.delete(listener);
	};
}
