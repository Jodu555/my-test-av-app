import { useState } from 'react';
import { Text, View } from 'react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Disclosure, Field, panel, Records } from '@/components/ToolPanel';
import { Button } from '@/components/ui/Button';
import useStore from '@/hooks/useStore';
import { apiRequest, getErrorMessage } from '@/lib/api';
import type { FranchiseContent, FranchiseData, Movie, SubFranchise } from '@/types';

const blank = { id: '', name: '', logo: '', description: '' };
const empty: FranchiseData = { ...blank, backgroundImage: '', mainContent: [], subFranchises: [] };

function stripMetadata(item: FranchiseContent): FranchiseContent {
	if (item.type === 'series') return { type: item.type, id: item.id };
	const { type, id, description, year, poster } = item;
	return { type, id, description, year, poster };
}

function Metadata({ data, change }: { data: typeof blank; change: (patch: Partial<typeof blank>) => void }) {
	return <>
		<Field label="ID" value={data.id} change={(id) => change({ id: id.trim().toLowerCase() })} />
		<Field label="Name" value={data.name} change={(name) => change({ name })} />
		<Field label="Logo URL" value={data.logo} change={(logo) => change({ logo })} />
		<Field label="Description" multiline value={data.description} change={(description) => change({ description })} />
	</>;
}

function ContentEditor({ items, change }: { items: FranchiseContent[]; change: (items: FranchiseContent[]) => void }) {
	const series = useStore((state) => state.series);
	const byID = useStore((state) => state.seriesByUUID);
	const token = useStore((state) => state.authToken);
	const [query, setQuery] = useState('');
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [movieNames, setMovieNames] = useState<Record<string, string>>({});
	const term = query.trim().toLowerCase();
	const matches = term ? series.filter((item) => `${item.title} ${item.UUID}`.toLowerCase().includes(term)).slice(0, 6) : [];
	const added = (id: string) => items.some((item) => item.id === id);

	async function addMovie() {
		const id = query.trim();
		setBusy(true);
		setError('');
		try {
			const { item } = await apiRequest<{ item: Movie }>(`/franchise/query/${encodeURIComponent(id)}`, { token });
			if (item?.UUID !== id) throw new Error('Movie not found.');
			setMovieNames((prev) => ({ ...prev, [id]: item.primaryName }));
			change([...items, { type: 'movie', id, year: new Date().getFullYear(), poster: '', description: '' }]);
			setQuery('');
		} catch (err) { setError(getErrorMessage(err)); }
		finally { setBusy(false); }
	}

	function move(index: number, delta: number) {
		const next = [...items];
		const [item] = next.splice(index, 1);
		next.splice(index + delta, 0, item);
		change(next);
	}

	return <>
		{items.map((item, index) => {
			const update = (patch: Partial<{ year: number; poster: string; description: string }>) =>
				change(items.map((entry, i) => i === index ? { ...entry, ...patch } : entry));
			return <Disclosure key={`${item.id}-${index}`} title={`${index + 1}. ${byID[item.id]?.title || movieNames[item.id] || item.id}`}
				summary={item.type}>
				<Text selectable style={panel.text}>{item.id}</Text>
				{item.type === 'movie' && <>
					<Field label="Release year" value={String(item.year || '')} change={(year) => update({ year: Number(year.replace(/\D/g, '').slice(0, 4)) })} />
					<Field label="Poster URL" value={item.poster} change={(poster) => update({ poster })} />
					<Field label="Movie description" multiline value={item.description} change={(description) => update({ description })} />
				</>}
				<View style={panel.row}>
					<Button title="Up" size="sm" variant="secondary" disabled={!index} onPress={() => move(index, -1)} />
					<Button title="Down" size="sm" variant="secondary" disabled={index === items.length - 1} onPress={() => move(index, 1)} />
					<Button title="Remove" size="sm" variant="danger" onPress={() => change(items.filter((_, i) => index !== i))} />
				</View>
			</Disclosure>;
		})}
		<Field label="Find a series or enter a movie UUID" value={query} change={setQuery} />
		{matches.map((item) => <Button key={item.UUID} title={`Add ${item.title}`} disabled={added(item.UUID)}
			variant="secondary" onPress={() => { change([...items, { type: 'series', id: item.UUID }]); setQuery(''); }} />)}
		{query.trim().startsWith('MO-') && <Button title="Validate and add movie" loading={busy} disabled={added(query.trim())} onPress={addMovie} />}
		{error ? <Text style={panel.error}>{error}</Text> : null}
	</>;
}

export function FranchiseEditor() {
	const token = useStore((state) => state.authToken);
	const franchises = useStore((state) => state.franchises);
	const refresh = useStore((state) => state.fetchFranchises);
	const loadError = useStore((state) => state.franchisesError);
	const [draft, setDraft] = useState<FranchiseData | null>(null);
	const [originalID, setOriginalID] = useState('');
	const [error, setError] = useState('');
	const [deleting, setDeleting] = useState(false);
	const [busy, setBusy] = useState(false);
	function edit(item: FranchiseData) {
		setOriginalID(item.id);
		setError('');
		setDraft({ ...item, mainContent: item.mainContent.map(stripMetadata),
			subFranchises: item.subFranchises.map((sub) => ({ ...sub, content: sub.content.map(stripMetadata) })) });
	}
	async function save(remove = false) {
		if (!draft || busy) return;
		setBusy(true);
		setError('');
		try {
			await apiRequest(originalID ? `/franchise/${encodeURIComponent(originalID)}` : '/franchise', {
				token, method: remove ? 'DELETE' : originalID ? 'PUT' : 'POST',
				body: remove ? undefined : draft,
			});
			setDraft(null);
			await refresh(true);
		} catch (err) { setError(getErrorMessage(err)); }
		finally { setDeleting(false); setBusy(false); }
	}
	if (!draft) return <>
		{loadError ? <Text style={panel.error}>{loadError}</Text> : null}
		<Button title="New franchise" icon="add" onPress={() => edit(empty)} />
		<Records items={franchises} describe={(item) => `${item.name} ${item.id}`}
			render={(item) => <Button key={item.id} title={item.name} variant="secondary" onPress={() => edit(item)} />} />
	</>;
	const patch = (data: Partial<FranchiseData>) => setDraft((current) => current && { ...current, ...data });
	const valid = draft.name.trim() && draft.id && draft.subFranchises.every((sub) => sub.name.trim() && sub.id) &&
		new Set(draft.subFranchises.map((sub) => sub.id)).size === draft.subFranchises.length;
	return <>
		<Metadata data={draft} change={patch} />
		<Field label="Background image URL" value={draft.backgroundImage} change={(backgroundImage) => patch({ backgroundImage })} />
		<Text style={panel.label}>Main collection</Text>
		<ContentEditor items={draft.mainContent} change={(mainContent) => patch({ mainContent })} />
		<Text style={panel.label}>Sub-franchises</Text>
		{draft.subFranchises.map((sub, index) => {
			const update = (data: Partial<SubFranchise>) => setDraft((current) => current && ({
				...current, subFranchises: current.subFranchises.map((entry, i) => i === index ? { ...entry, ...data } : entry),
			}));
			return <Disclosure key={index} title={sub.name || 'New collection'}>
				<Metadata data={sub} change={update} />
				<ContentEditor items={sub.content} change={(content) => update({ content })} />
				<Button title="Remove collection" variant="danger" onPress={() =>
					patch({ subFranchises: draft.subFranchises.filter((_, i) => i !== index) })} />
			</Disclosure>;
		})}
		<Button title="Add collection" variant="outline" onPress={() =>
			patch({ subFranchises: [...draft.subFranchises, { ...blank, content: [] }] })} />
		{!valid && <Text style={panel.text}>Give each collection a unique ID and a name.</Text>}
		{error ? <Text style={panel.error}>{error}</Text> : null}
		<View style={panel.row}>
			<Button title="Save franchise" loading={busy} disabled={!valid} onPress={() => save()} />
			<Button title="Cancel" disabled={busy} variant="secondary" onPress={() => setDraft(null)} />
			{originalID ? <Button title="Delete" variant="danger" disabled={busy} onPress={() => setDeleting(true)} /> : null}
		</View>
		<ConfirmModal visible={deleting} title="Delete franchise?" message={`Remove ${originalID} and its collections?`}
			destructive loading={busy} onCancel={() => setDeleting(false)} onConfirm={() => save(true)} />
	</>;
}
