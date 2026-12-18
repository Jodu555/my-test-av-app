import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ConfirmModal';
import { AccountJobs } from '@/components/AccountJobs';
import { PreviewQueue } from '@/components/PreviewQueue';
import { FranchiseEditor } from '@/components/FranchiseEditor';
import { StackHeader } from '@/components/StackHeader';
import { Details, Disclosure, Field, Records, panel, sensitiveKey } from '@/components/ToolPanel';
import { Button } from '@/components/ui/Button';
import { COLORS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { apiRequest, getErrorMessage, type RequestOptions } from '@/lib/api';
import { formatDateTime, formatRuntime } from '@/lib/format';
import { LANGUAGE_OPTIONS } from '@/lib/settings';
import { Role, type AdminAccount, type AdminOverview } from '@/types';

const sections = ['Overview', 'Accounts', 'Emails', 'Jobs', 'Preview queue', 'Franchises', 'Config', 'Cache', 'Subsystems', 'Ignore list', 'Tooling'] as const;
type Section = typeof sections[number];
interface Mail {
	UUID: string; account_UUID: string; subject: string; email_type: string; status: string;
	html?: string; text?: string; data?: unknown; created_at: number; sent_at?: number;
}
interface Ignored { serie_UUID: string; lang?: string }
interface Subsystem { id: string; status: string; series?: string[] }
interface Move {
	ID: string; serie_UUID: string; fromSubID: string; toSubID: string;
	meta: { progress: number; result: string; movingStarted: number; isAdditional: boolean };
}
interface Change {
	message: string; path: string; method: 'DELETE' | 'POST' | 'PATCH'; body?: unknown;
}

function configEntries(data: Record<string, unknown>, prefix = ''): [string, unknown][] {
	const entries: [string, unknown][] = [];
	for (const [key, value] of Object.entries(data)) {
		if (sensitiveKey.test(key)) continue;
		const path = `${prefix}${key}`;
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			entries.push(...configEntries(value as Record<string, unknown>, `${path}.`));
		} else entries.push([path, value]);
	}
	return entries;
}

function ConfigValue({ entry: [key, value], admin, confirm }: {
	entry: [string, unknown]; admin: boolean; confirm: (change: Change) => void;
}) {
	const original = String(value);
	const [draft, setDraft] = useState(original);
	const editable = admin && !['version', 'system.PORT', 'system.PUBLIC_API_ENDPOINT', 'smtp.auth.host'].includes(key)
		&& ['string', 'number', 'boolean'].includes(typeof value);
	const invalid = typeof value === 'number' && (!draft.trim() || !Number.isFinite(Number(draft)));
	return <View style={panel.card}>
		<Text style={panel.label}>{key}</Text>
		{!editable ? <Details value={value} /> : <>
			{typeof value === 'boolean'
				? <Button title={draft === 'true' ? 'Enabled' : 'Disabled'} variant="secondary"
					onPress={() => setDraft(String(draft !== 'true'))} />
				: <Field label={key} value={draft} change={setDraft} />}
			{draft !== original && <Button title="Save change" disabled={invalid} onPress={() => confirm({
				path: 'config', method: 'POST', message: `Update ${key} on the server?`,
				body: { key, value: typeof value === 'boolean' ? draft === 'true' : typeof value === 'number' ? Number(draft) : draft },
			})} />}
		</>}
	</View>;
}

function AdminPanel({ section, admin, token }: { section: Section; admin: boolean; token: string }) {
	const overview = useStore((state) => state.adminOverview);
	const accounts = useStore((state) => state.adminAccounts);
	const subsystems = useStore((state) => state.adminSubsystems) as Subsystem[];
	const moving = useStore((state) => state.adminMovingItems) as Move[];
	const series = useStore((state) => state.seriesByUUID);
	const [emails, setEmails] = useState<Mail[]>([]);
	const [ignored, setIgnored] = useState<Ignored[]>([]);
	const [config, setConfig] = useState<Record<string, unknown>>({});
	const [cache, setCache] = useState('');
	const [item, setItem] = useState('');
	const [keys, setKeys] = useState<string[]>([]);
	const [value, setValue] = useState<string | null>(null);
	const [newKey, setNewKey] = useState('');
	const [newValue, setNewValue] = useState('{}');
	const [seriesID, setSeriesID] = useState('');
	const [selectedSeries, setSelectedSeries] = useState<string[]>([]);
	const [language, setLanguage] = useState('');
	const [target, setTarget] = useState('');
	const [filepath, setFilepath] = useState('');
	const [filename, setFilename] = useState('');
	const [parsed, setParsed] = useState<unknown>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [notice, setNotice] = useState('');
	const [change, confirm] = useState<Change | null>(null);
	const generation = useRef(0);
	const cachePath = `cache/caches/${encodeURIComponent(cache)}`;
	const itemPath = `${cachePath}/items/${encodeURIComponent(item)}`;

	const request = useCallback(<T,>(path: string, options?: RequestOptions) =>
		apiRequest<T>(`/admin/${path}`, { ...options, token }), [token]);

	const load = useCallback(async () => {
		const id = ++generation.current;
		const current = () => generation.current === id && useStore.getState().authToken === token;
		setBusy(true);
		setError('');
		const store = useStore.getState();
		try {
			switch (section) {
				case 'Jobs': await store.fetchJobs(); break;
				case 'Franchises': await Promise.all([store.fetchFranchises(true), store.fetchSeries()]); break;
				case 'Preview queue': await store.fetchSeries(); break;
				case 'Overview': {
					const data = await request<AdminOverview>('overview');
					if (current()) store.setAdminOverview(data);
					break;
				}
				case 'Accounts': {
					const data = await request<AdminAccount[]>('accounts');
					if (current()) store.setAdminAccounts(data);
					break;
				}
				case 'Emails': {
					const data = await request<Mail[]>('emails');
					if (current()) setEmails(data.sort((a, b) => b.created_at - a.created_at));
					break;
				}
				case 'Config': {
					const data = await request<Record<string, unknown>>('config');
					if (current()) setConfig(data);
					break;
				}
				case 'Cache': {
					// Keys in this cache are bearer tokens.
					if (cache === 'auth') { setKeys([]); break; }
					if (item) {
						const data = await request<{ data: unknown }>(itemPath);
						if (current()) setValue(JSON.stringify(data.data, null, 2));
					} else {
						const data = cache ? (await request<{ data: string[] }>(`${cachePath}/keys`)).data
							: await request<string[]>('cache/caches');
						if (current()) setKeys(data);
					}
					break;
				}
				case 'Subsystems': {
					void store.fetchSeries();
					const [systems, moves] = await Promise.all([
						request<Subsystem[]>('subsystems'), request<Move[]>('subsystems/movingItems'),
					]);
					if (current()) {
						store.setAdminSubsystems(systems);
						store.setAdminMovingItems(moves);
					}
					break;
				}
				case 'Ignore list': {
					void store.fetchSeries();
					const data = await request<Ignored[]>('ignoranceItems');
					if (current()) setIgnored(data);
					break;
				}
			}
		} catch (err) {
			if (current()) setError(getErrorMessage(err));
		} finally {
			if (current()) setBusy(false);
		}
	}, [section, token, request, cache, item, cachePath, itemPath]);

	useEffect(() => {
		void load();
		const cancel = () => { generation.current += 1; };
		return cancel;
	}, [load]);

	async function submit() {
		if (!change || busy) return;
		setBusy(true);
		setError('');
		setNotice('');
		try {
			const response = await request<{ status?: string; message?: string }>(change.path, {
				method: change.method, body: change.body,
			});
			if (response?.status === 'error') throw new Error(response.message || 'Change failed.');
			if (useStore.getState().authToken !== token) return;
			setNotice('Change submitted.');
			setSeriesID('');
			setSelectedSeries([]);
			setNewKey('');
			setNewValue('{}');
			if (item && change.method === 'DELETE') {
				setValue(null);
				setItem('');
			} else await load();
		} catch (err) {
			setError(getErrorMessage(err));
		} finally {
			setBusy(false);
			confirm(null);
		}
	}

	async function parse() {
		setBusy(true);
		setParsed(undefined);
		setError('');
		try {
			setParsed(await request('tooling/filenameParser', { method: 'POST', body: { filepath, filename } }));
		} catch (err) {
			setError(getErrorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	const seriesName = (id: string) => series[id]?.title || id;
	// Failed moves keep their original start timestamp on the server.
	const pending = moving.filter(({ meta }) =>
		meta.progress < 0 || (!meta.movingStarted && meta.progress < 100));
	const additional = pending.filter((move) => move.meta.isAdditional);
	const queueIDs = series[seriesID] && !selectedSeries.includes(seriesID)
		? [...selectedSeries, seriesID] : selectedSeries;
	const processMoves = (items: Move[]) => confirm({
		method: 'POST', path: 'subsystems/movingItems', body: { IDs: items.map((move) => move.ID) },
		message: `Start ${items.length} pending ${items.length === 1 ? 'transfer' : 'transfers'}?`,
	});
	const createKey = () => {
		const key = newKey.trim();
		if (!key || key === '.' || key === '..' || keys.includes(key)) {
			setError('Choose a new, non-empty cache key.');
			return;
		}
		try {
			confirm({
				method: 'POST', path: `${cachePath}/items/${encodeURIComponent(key)}`,
				body: JSON.parse(newValue), message: `Create ${key} in ${cache}?`,
			});
		} catch { setError('Enter a valid JSON value.'); }
	};
	const matches = seriesID.trim() ? Object.values(series).filter((entry) =>
		`${entry.title} ${entry.UUID}`.toLowerCase().includes(seriesID.trim().toLowerCase())).slice(0, 6) : [];
	const picker = <>
		<Field label="Series title or UUID" value={seriesID} change={setSeriesID} />
		{series[seriesID] ? <Text style={panel.text}>{seriesName(seriesID)}</Text> :
			matches.map((entry) => <Button key={entry.UUID} title={entry.title} variant="secondary"
				onPress={() => setSeriesID(entry.UUID)} />)}
	</>;
	return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={panel.content}
		refreshControl={<RefreshControl refreshing={busy} onRefresh={load} enabled={!busy} tintColor={COLORS.accent} />}>
		{section !== 'Jobs' && section !== 'Preview queue' && <View style={panel.row}>
			<Text style={[panel.title, { flex: 1 }]}>{section}</Text>
			{section !== 'Tooling' && <Button title="Refresh" icon="refresh" size="sm" variant="outline"
				loading={busy} onPress={load} />}
		</View>}
		{section === 'Jobs' && <AccountJobs history />}
		{section === 'Preview queue' && <PreviewQueue />}
		{section === 'Franchises' && <FranchiseEditor />}
		{error ? <Text style={panel.error}>{error}</Text> : notice ? <Text style={panel.text}>{notice}</Text> : null}
		{section === 'Overview' && Object.entries(overview ?? {}).map(([key, data]) =>
			<View key={key} style={[panel.card, panel.row]}>
				<Text style={[panel.text, { flex: 1, textTransform: 'capitalize' }]}>
					{key.replace('Entitys', 'Entities').replace('Entrys', 'Entries').replace(/([A-Z])/g, ' $1')}
				</Text>
				{typeof data === 'object' ? <Details value={data} /> : <Text style={panel.label}>
					{key === 'totalRuntime' ? formatRuntime(Number(data)) : typeof data === 'boolean'
						? data ? 'Online' : 'Offline' : String(data)}
				</Text>}
			</View>)}
		{section === 'Accounts' && <Records items={accounts}
			describe={(account) => `${account.username} ${account.email} ${account.UUID} ${account.status} ${Role[account.role]}`}
			render={(account) => <Disclosure key={account.UUID} title={account.username}
				summary={`${Role[account.role] ?? account.role} · ${account.status} · ${account.email || 'No email'}`}>
				<Details value={account} />
			</Disclosure>} />}
		{section === 'Emails' && <Records items={emails}
			describe={(mail) => `${mail.subject} ${mail.email_type} ${mail.status} ${mail.account_UUID} ${mail.UUID}`}
			render={(mail) => <Disclosure key={mail.UUID} title={mail.subject}
				summary={`${mail.email_type} · ${mail.status} · ${formatDateTime(mail.sent_at || mail.created_at)}`}>
				<Text selectable style={panel.text}>{mail.UUID} · {mail.account_UUID}</Text>
				<Text selectable style={panel.detail}>{mail.text || 'No plain text'}</Text>
				<Disclosure title="HTML source"><Text selectable style={panel.detail}>{mail.html || 'No HTML'}</Text></Disclosure>
				<Disclosure title="Data"><Details value={mail.data} /></Disclosure>
			</Disclosure>} />}
		{section === 'Config' && <>
			<Text style={panel.text}>{admin ? 'Changes affect all users.' : 'Read only.'} Credentials are hidden.</Text>
			<Records items={configEntries(config)} describe={([key]) => key}
				render={(entry) => <ConfigValue key={`${entry[0]}-${entry[1]}`} entry={entry} admin={admin} confirm={confirm} />} />
		</>}
		{section === 'Cache' && <>
			{cache ? <Button title={item ? 'Back to keys' : 'Back to caches'} variant="secondary"
				onPress={() => {
					setError(''); setNotice(''); setValue(null); setKeys([]); setNewKey(''); setNewValue('{}');
					if (item) setItem(''); else setCache('');
				}} /> : null}
			<Text selectable style={panel.label}>{cache || 'Available caches'}{item ? ` / ${item}` : ''}</Text>
			{cache === 'auth' && <Text style={panel.text}>Session keys are hidden.</Text>}
			{item ? value !== null && <>
				{admin ? <Field label="JSON value" multiline value={value} change={setValue} />
					: <Text selectable style={panel.detail}>{value}</Text>}
				{admin && <Button title="Save JSON" disabled={busy} onPress={() => {
					try {
						confirm({ method: 'POST', path: itemPath, body: JSON.parse(value), message: `Replace ${item} in ${cache}?` });
					} catch { setError('Enter a valid JSON value.'); }
				}} />}
				<Button title="Delete key" variant="danger" disabled={busy} onPress={() =>
					confirm({ method: 'DELETE', path: itemPath, message: `Delete ${item} from ${cache}?` })} />
			</> : <>
				{cache && cache !== 'auth' && admin && <Disclosure title="New cache entry">
					<Field label="New key" value={newKey} change={setNewKey} />
					<Field label="New JSON value" multiline value={newValue} change={setNewValue} />
					<Button title="Create key" disabled={busy || !newKey.trim() || !newValue.trim()} onPress={createKey} />
				</Disclosure>}
				{cache && admin ? <Button title="Clear cache" variant="danger" disabled={busy} onPress={() =>
					confirm({ method: 'DELETE', path: cachePath, message: `Delete every key from ${cache}?` })} /> : null}
				<Records key={cache} items={keys} describe={(key) => key}
					render={(key) => <Button key={key} variant="secondary" title={key} disabled={busy}
						onPress={() => {
							setNotice(''); setKeys([]); setValue(null);
							if (cache) setItem(key); else setCache(key);
						}} />} />
			</>}
		</>}
		{section === 'Ignore list' && <>
			<View style={panel.card}>
				{picker}
				<View style={panel.row}>
					{['', ...LANGUAGE_OPTIONS].map((lang) => <Button key={lang} size="sm" title={lang || 'All languages'}
						variant={language === lang ? 'primary' : 'secondary'} onPress={() => setLanguage(lang)} />)}
				</View>
				<Button title="Ignore series" disabled={!series[seriesID] || busy}
					onPress={() => confirm({ path: 'ignoranceItems', method: 'POST',
						message: `Ignore ${seriesName(seriesID)} (${language || 'all languages'})?`,
						body: { serie_UUID: seriesID, lang: language || undefined } })} />
			</View>
			<Records items={ignored} describe={(entry) => `${entry.serie_UUID} ${seriesName(entry.serie_UUID)} ${entry.lang}`}
				render={(entry, index) => <View key={`${entry.serie_UUID}-${index}`} style={panel.card}>
					<Text style={panel.label}>{seriesName(entry.serie_UUID)} · {entry.lang || 'All languages'}</Text>
					<Button title="Remove series" variant="danger" size="sm" onPress={() => confirm({
						path: `ignoranceItems/${encodeURIComponent(entry.serie_UUID)}`, method: 'DELETE',
						message: `Remove all ignore rules for ${seriesName(entry.serie_UUID)}?`,
					})} />
				</View>} />
		</>}
		{section === 'Subsystems' && <>
			{subsystems.map(({ series: ids = [], ...system }) => <Disclosure key={system.id}
				title={system.id} summary={`${system.status} · ${ids.length} series`}>
				<Details value={system} />
				<Records items={ids} describe={(id) => `${seriesName(id)} ${id}`}
					render={(id) => <Text key={id} selectable style={panel.detail}>{seriesName(id)} · {id}</Text>} />
			</Disclosure>)}
			{admin && <Disclosure title="Queue a series transfer">
				{picker}
				<Button title="Select another series" variant="outline" disabled={!series[seriesID]}
					onPress={() => { setSelectedSeries(queueIDs); setSeriesID(''); }} />
				{selectedSeries.map((id) => <Button key={id} title={`Remove ${seriesName(id)}`} size="sm"
					variant="secondary" onPress={() => setSelectedSeries(selectedSeries.filter((key) => key !== id))} />)}
				<Text style={panel.text}>Destination</Text>
				{subsystems.map((system) => <Button key={system.id} title={system.id}
					variant={target === system.id ? 'primary' : 'secondary'} onPress={() => setTarget(system.id)} />)}
				<Button title="Add to queue" disabled={!queueIDs.length || !target || busy || (!!seriesID && !series[seriesID])} onPress={() => confirm({
					method: 'PATCH', path: 'subsystems/movingItems', body: { to: target, seriesIDs: queueIDs },
					message: `Queue ${queueIDs.length === 1 ? seriesName(queueIDs[0]) : `${queueIDs.length} series`} for transfer to ${target}?`,
				})} />
			</Disclosure>}
			<Text style={panel.title}>Transfers</Text>
			{pending.length > 0 && <View style={panel.row}>
				<Button title={`Process all (${pending.length})`} size="sm" disabled={busy} onPress={() => processMoves(pending)} />
				{additional.length > 0 && <Button title={`Process additional (${additional.length})`} size="sm" variant="outline"
					disabled={busy} onPress={() => processMoves(additional)} />}
			</View>}
			{admin && moving.some((move) => move.meta.isAdditional) &&
				<Button title="Clear additional transfers" variant="danger" onPress={() => confirm({
					method: 'DELETE', path: 'subsystems/movingItems/additionals', message: 'Remove all additional transfers?',
				})} />}
			<Records items={moving} describe={(move) => `${seriesName(move.serie_UUID)} ${move.ID} ${move.fromSubID} ${move.toSubID}`}
				render={(move) => <Disclosure key={move.ID} title={seriesName(move.serie_UUID)}
					summary={`${move.fromSubID} → ${move.toSubID} · ${move.meta.result || `${move.meta.progress}%`}`}>
					<Details value={move} />
					{pending.includes(move) && <Button title={move.meta.progress < 0 ? 'Retry' : 'Process'} disabled={busy} onPress={() => confirm({
						method: 'POST', path: 'subsystems/movingItems', body: { IDs: [move.ID] },
						message: `Start transfer of ${move.ID} to ${move.toSubID}?`,
					})} />}
				</Disclosure>} />
		</>}
		{section === 'Tooling' && admin && <>
			<Text style={panel.label}>Filename parser</Text>
			<Field label="File path" value={filepath} change={setFilepath} />
			<Field label="Filename" value={filename} change={setFilename} />
			<Button title="Parse filename" disabled={!filename.trim()} loading={busy} onPress={parse} />
			{parsed !== undefined && <Details value={parsed} />}
		</>}
		<ConfirmModal visible={!!change} title="Confirm server change" message={change?.message ?? ''}
			destructive={change?.method === 'DELETE'} loading={busy} onCancel={() => confirm(null)} onConfirm={submit} />
	</ScrollView>;
}

export default function AdminScreen() {
	const role = useStore((state) => state.user?.role ?? 0);
	const token = useStore((state) => state.authToken);
	const [selected, setSelected] = useState<Section>('Overview');
	const admin = role >= Role.Admin;
	const section = !admin && selected === 'Tooling' ? 'Overview' : selected;
	return <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={['bottom']}>
		<StackHeader title="Admin console" />
		{role < Role.Mod || !token ? <Text style={panel.text}>Moderator access required.</Text> : <>
			<View>
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[panel.row, { padding: 12 }]}>
					{sections.filter((tab) => tab !== 'Tooling' || admin).map((tab) =>
						<Button key={tab} size="sm" title={tab} variant={section === tab ? 'primary' : 'secondary'}
							onPress={() => setSelected(tab)} />)}
				</ScrollView>
			</View>
			<AdminPanel key={`${role}-${section}`} section={section} token={token} admin={admin} />
		</>}
	</SafeAreaView>;
}
