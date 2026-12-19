import { useState } from 'react';
import { Text, View } from 'react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Details, Disclosure, panel, Records } from '@/components/ToolPanel';
import { Button } from '@/components/ui/Button';
import useStore from '@/hooks/useStore';
import { formatDateTime } from '@/lib/format';
import { Role, type JobRegistryEntry } from '@/types';

const registry: JobRegistryEntry[] = [
	{ type: 'crawl', name: 'Crawl the archive', minimumRole: Role.Mod },
	{ type: 'checkForUpdates-smart', name: 'Check for updates (smart)', minimumRole: Role.Mod },
	{ type: 'generatePreviewImages', name: 'Generate preview images', minimumRole: Role.Admin },
	{ type: 'checkForUpdates-old', name: 'Check for updates (legacy)', minimumRole: Role.Admin },
];

export function AccountJobs({ history = false }: { history?: boolean }) {
	const user = useStore((state) => state.user);
	const socketStatus = useStore((state) => state.socketStatus);
	const socketUUID = useStore((state) => state.socketUUID);
	const socketID = useStore((state) => state.socketID);
	const jobs = useStore((state) => state.jobs);
	const loading = useStore((state) => state.jobsLoading);
	const loadError = useStore((state) => state.jobsError);
	const refresh = useStore((state) => state.fetchJobs);
	const run = useStore((state) => state.runJob);
	const remove = useStore((state) => state.deleteJob);
	const [busy, setBusy] = useState('');
	const [error, setError] = useState('');
	const [deleting, setDeleting] = useState('');
	if (!user) return null;
	const allowed = registry.filter((item) => user.role >= item.minimumRole);
	const visible = jobs.filter((job) => allowed.some((item) => item.type === job.type))
		.sort((a, b) => b.created_at - a.created_at);

	async function perform(id: string, deletingRecord = false) {
		if (busy) return;
		setBusy(id);
		setError('');
		const result = await (deletingRecord ? remove(id) : run(id));
		if (!result.ok) setError(result.error || 'Job request failed.');
		setBusy('');
		setDeleting('');
	}

	return <View style={{ gap: 10 }}>
		{allowed.length > 0 && <>
			<View style={panel.row}>
				<Text style={[panel.title, { flex: 1 }]}>Jobs</Text>
				<Button title="Refresh" icon="refresh" variant="outline" size="sm" loading={loading} onPress={refresh} />
			</View>
			{error || loadError ? <Text style={panel.error}>{error || loadError}</Text> : null}
			{allowed.map(({ type, name }) => {
				const job = visible.find((entry) => entry.type === type);
				const running = job && Number(job.finished_at) === 0 && Number(job.failed_at) === 0;
				const status = job?.failed_at ? 'Failed' : running ? 'Running' : job?.finished_at ? 'Finished' : job?.status;
				return <View key={type} style={panel.card}>
					<Text style={panel.label}>{name}</Text>
					<Text style={job?.failed_at ? panel.error : panel.text}>{job
						? `${status ?? 'Last run'} · ${formatDateTime(job.failed_at || job.finished_at || job.created_at)}`
						: loading ? 'Loading…' : 'No previous runs'}</Text>
					{job?.progress != null && <Text style={panel.text}>Progress: {job.progress}%</Text>}
					{job?.logs?.length ? <Disclosure title="Latest logs" summary={job.logs.at(-1)}>
						<Text selectable style={panel.detail}>{job.logs.slice(-100).reverse().join('\n')}</Text>
					</Disclosure> : null}
					{job?.result != null && <Disclosure title="Result"><Details value={job.result} /></Disclosure>}
					<View style={panel.row}>
						<Button title={running ? 'Running…' : 'Start'} size="sm" icon="play"
							loading={busy === type} disabled={loading || !!busy || !!running} onPress={() => perform(type)} />
						{job && !running && <Button title="Delete record" variant="danger" size="sm"
							disabled={!!busy} onPress={() => setDeleting(job.UUID)} />}
					</View>
				</View>;
			})}
			{history && <>
				<Text style={panel.title}>All runs</Text>
				<Records items={visible} describe={(job) => `${job.type} ${job.UUID} ${job.failed_at ? 'failed' : job.finished_at ? 'finished' : 'running'}`}
					render={(job) => <Disclosure key={job.UUID} title={job.type}
						summary={`${job.failed_at ? 'Failed' : job.finished_at ? 'Finished' : 'Running'} · ${formatDateTime(job.created_at)}`}>
						<Details value={job} />
						{!!(job.failed_at || job.finished_at) && <Button title="Delete record" variant="danger"
							disabled={!!busy} onPress={() => setDeleting(job.UUID)} />}
					</Disclosure>} />
			</>}
			<ConfirmModal visible={!!deleting} title="Delete job record?" message="This removes the run and its saved logs."
				destructive confirmLabel="Delete" loading={!!busy} onCancel={() => setDeleting('')}
				onConfirm={() => perform(deleting, true)} />
		</>}
		{!history && user.settings.developerMode.value && <Disclosure title="Developer diagnostics">
			<Details value={{
				socket: { status: socketStatus, socketUUID, socketID },
				user: { UUID: user.UUID, username: user.username, role: user.role, status: user.status, activity: user.activityDetails },
				settings: user.settings, registry: allowed, jobs: visible,
			}} />
		</Disclosure>}
	</View>;
}
