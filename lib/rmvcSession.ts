let activeSessionID: string | null = null;

export function getActiveRmvcSession(): string | null {
	return activeSessionID;
}

export function setActiveRmvcSession(sessionID: string | null): void {
	activeSessionID = sessionID;
}

export function clearActiveRmvcSession(): void {
	activeSessionID = null;
}
