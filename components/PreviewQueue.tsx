import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Details, Disclosure, panel } from '@/components/ToolPanel';
import { Button } from '@/components/ui/Button';
import useStore from '@/hooks/useStore';
import { apiRequest, getErrorMessage } from '@/lib/api';

interface Queue {
	name: string;
	isPaused: boolean;
	counts?: Record<string, number>;
	jobs: { id: string; name: string; progress: number; data?: { entity?: { serie_UUID: string } } }[];
}
const statuses = ['active', 'waiting', 'failed', 'completed'];
const queueName = 'previewImageQueue';
const pageSize = 50;

export function PreviewQueue() {
	const token = useStore((state) => state.authToken);
	const series = useStore((state) => state.seriesByUUID);
	const focused = useIsFocused();
	const [status, setStatus] = useState('active');
	const [queue, setQueue] = useState<Queue>();
	const [page, setPage] = useState(1);
	const [error, setError] = useState('');
	const [action, setAction] = useState('');
	const [busy, setBusy] = useState(false);
	const [refresh, setRefresh] = useState(0);

	useEffect(() => {
		if (!focused || busy) return;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;
		async function poll() {
			try {
				if (AppState.currentState === 'active') {
					const data = await apiRequest<{ queues: Queue[]; message?: string }>('/bullboard/queues/', {
						token, query: { activeQueue: queueName, page, jobsPerPage: pageSize, status },
					});
					const result = data.queues?.find((q) => q.name === queueName);
					if (!result) throw new Error(data.message || 'The preview queue is unavailable.');
					if (cancelled) return;
					setQueue(result);
					setError('');
				}
				if (!cancelled) timer = setTimeout(poll, 2000);
			} catch (err) {
				if (!cancelled) setError(getErrorMessage(err));
			}
		}
		void poll();
		return () => { cancelled = true; clearTimeout(timer); };
	}, [token, page, status, busy, focused, refresh]);

	async function update() {
		if (!action || busy) return;
		setBusy(true);
		try {
			const result = await apiRequest<{ status?: boolean; message?: string }>(
				`/bullboard/queues/${queueName}/${action}`, { token, method: 'PUT' },
			);
			if (result?.status === false) throw new Error(result.message || 'Queue action failed.');
			setPage(1);
			setAction('');
		} catch (err) {
			setError(getErrorMessage(err));
		} finally { setBusy(false); }
	}

	return <>
		<Text style={panel.title}>Preview image queue</Text>
		<View style={panel.row}>
			{statuses.map((key) => <Button key={key} size="sm" title={`${key} ${queue?.counts?.[key] ?? ''}`}
				variant={status === key ? 'primary' : 'secondary'} onPress={() => {
					if (status !== key) { setQueue(undefined); setPage(1); setStatus(key); }
				}} />)}
		</View>
		{error ? <Text style={panel.error}>{error}</Text> : !queue && <Text style={panel.text}>Loading queue…</Text>}
		<View style={panel.row}>
			<Button title="Refresh" size="sm" variant="outline" onPress={() => setRefresh(refresh + 1)} />
			{queue && <>
				<Button size="sm" title={queue.isPaused ? 'Resume' : 'Pause'}
					onPress={() => setAction(queue.isPaused ? 'resume' : 'pause')} />
				<Button size="sm" title="Retry failed" variant="outline" onPress={() => setAction('retry/failed')} />
				<Button size="sm" title="Clean completed" variant="danger" onPress={() => setAction('clean/completed')} />
			</>}
		</View>
		{queue && <>
			<View style={panel.row}>
				<Button size="sm" title="Previous" variant="secondary" disabled={page === 1}
					onPress={() => { setQueue(undefined); setPage(page - 1); }} />
				<Text style={panel.text}>Page {page}</Text>
				<Button size="sm" title="Next" variant="secondary" disabled={queue.jobs.length < pageSize}
					onPress={() => { setQueue(undefined); setPage(page + 1); }} />
			</View>
			{!queue.jobs.length && <Text style={panel.text}>No {status} jobs on this page.</Text>}
			{queue.jobs.map((job) => <Disclosure key={job.id} title={`#${job.id} · ${job.name}`}
				summary={`${job.progress}% · ${series[job.data?.entity?.serie_UUID ?? '']?.title ?? ''}`}>
				<Details value={job} />
			</Disclosure>)}
		</>}
		<ConfirmModal visible={!!action} title="Update preview queue?" message={`Apply ${action.replace('/', ' ')} to the server queue?`}
			error={error} loading={busy} onCancel={() => setAction('')} onConfirm={update} />
	</>;
}
