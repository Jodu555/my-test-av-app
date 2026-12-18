import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
	ActivityIndicator,
	Linking,
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackHeader } from '@/components/StackHeader';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorView } from '@/components/ui/StateViews';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { createSeriesFromTodo, todoCoverUrl, todoMetadata } from '@/lib/todo';
import { Role, type TodoItem } from '@/types';

function newTodo(items: TodoItem[], creator?: string): TodoItem {
	// Server primary key: varchar(8).
	let ID: string;
	do {
		ID = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
	} while (items.some((item) => item.ID === ID));
	return {
		ID,
		creator,
		sortOrder: items.length + 1,
		name: '',
		categorie: 'Anime',
		refs: {},
	};
}

function normalizeItems(items: TodoItem[]): TodoItem[] {
	return items.map((item, index) => ({ ...item, sortOrder: index + 1 }));
}

export default function StaffTodoScreen() {
	const user = useStore((state) => state.user);
	const token = useStore((state) => state.authToken);
	const admin = (user?.role ?? 0) >= Role.Admin;
	const todos = useStore((state) => state.todos);
	const todosLoading = useStore((state) => state.todosLoading);
	const todosError = useStore((state) => state.todosError);
	const fetchTodos = useStore((state) => state.fetchTodos);
	const saveTodos = useStore((state) => state.saveTodos);

	const canEdit = (typeof user?.role === 'number' ? user.role : Role.User) >= Role.Mod;

	const [changes, setChanges] = useState<{ base: TodoItem[]; items: TodoItem[] } | null>(null);
	const draft = changes?.items ?? todos;
	const conflict = changes && JSON.stringify(changes.base) !== JSON.stringify(todos);
	const [initialized, setInitialized] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [localError, setLocalError] = useState('');
	const [minimal, setMinimal] = useState(false);
	const [editingID, setEditingID] = useState<string | null>(null);
	const [accounts, setAccounts] = useState<{ UUID: string; username: string }[]>([]);
	const [creating, setCreating] = useState<TodoItem | null>(null);
	const [created, setCreated] = useState<Record<string, string>>({});
	const [retryAll, setRetryAll] = useState(false);

	useEffect(() => {
		if (!canEdit || !token) return;
		let active = true;
		void apiRequest<typeof accounts>('/todo/permittedAccounts', { token }).then((data) => {
			if (active && Array.isArray(data)) setAccounts(data);
		}).catch(() => undefined);
		return () => { active = false; };
	}, [canEdit, token]);

	useEffect(() => {
		let active = true;
		fetchTodos().finally(() => {
			if (active) setInitialized(true);
		});
		return () => {
			active = false;
		};
	}, [fetchTodos]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await fetchTodos();
		setRefreshing(false);
	}, [fetchTodos]);

	const dirty = useMemo(() => {
		if (!initialized) return false;
		return JSON.stringify(normalizeItems(draft)) !== JSON.stringify(normalizeItems(todos));
	}, [draft, todos, initialized]);

	const apply = (next: TodoItem[]) => {
		setLocalError('');
		if (!saving) setChanges({ base: changes?.base ?? todos, items: normalizeItems(next) });
	};

	const updateItem = (id: string, patch: Partial<TodoItem>) => {
		apply(draft.map((item) => (item.ID === id ? { ...item, ...patch } : item)));
	};

	const updateRef = (id: string, key: string, value: string) => {
		apply(
			draft.map((item) =>
				item.ID === id
					? { ...item, refs: { ...item.refs, [key]: value },
						scrapingInfo: { ...item.scrapingInfo, [key]: undefined } }
					: item,
			),
		);
	};

	const moveItem = (index: number, direction: number) => {
		const target = index + direction;
		if (target < 0 || target >= draft.length) return;
		const next = [...draft];
		const [moved] = next.splice(index, 1);
		next.splice(target, 0, moved);
		apply(next);
	};

	const addItem = () => {
		const item = newTodo(draft, user?.UUID);
		apply([...draft, item]);
		setEditingID(item.ID);
	};

	const removeItem = (id: string) => {
		apply(draft.filter((item) => item.ID !== id));
		if (editingID === id) setEditingID(null);
	};

	const handleSave = async (items = draft) => {
		if (!canEdit || saving || conflict || !initialized || todosError) return;
		const invalid = items.find((item) => !item.name.trim());
		if (invalid) {
			setLocalError('Every todo item needs a name before saving.');
			return;
		}
		for (const item of items) {
			const previous = todos.find((row) => row.ID === item.ID);
			for (const key of ['aniworld', 'sto']) {
				const url = item.refs?.[key];
				if (!url || url === previous?.refs?.[key]) continue;
				if (!/^https?:\/\/\S+$/i.test(url)) {
					setLocalError(`Enter a complete ${key} URL for ${item.name}.`);
					return;
				}
			}
		}
		setSaving(true);
		setLocalError('');
		const result = await saveTodos(normalizeItems(items));
		setSaving(false);
		if (!result.ok) {
			setLocalError(result.error || 'Could not save the todo list.');
		} else {
			setChanges(null);
			setEditingID(null);
		}
	};

	const createSeries = async () => {
		if (!admin || !creating || saving || dirty || conflict) return;
		setSaving(true);
		setLocalError('');
		try {
			const message = await createSeriesFromTodo(creating, token);
			if (useStore.getState().authToken !== token) return;
			setCreated((prev) => ({ ...prev, [creating.ID]: message }));
			void useStore.getState().fetchSeries(true);
		} catch (error) {
			setLocalError(getErrorMessage(error, 'Could not create series.'));
		} finally {
			setSaving(false);
			setCreating(null);
		}
	};

	const sortedDraft = useMemo(
		() => normalizeItems(draft),
		[draft],
	);

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="Todo board" />
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.content}
					showsVerticalScrollIndicator={false}
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={handleRefresh}
							tintColor={COLORS.accent}
							colors={[COLORS.accent]}
							progressBackgroundColor={COLORS.surface}
						/>
					}
				>
					<View style={styles.toolbar}>
						<View style={styles.toolbarLeft}>
							<View style={styles.rolePill}>
								<Ionicons
									name={canEdit ? 'create-outline' : 'eye-outline'}
									size={14}
									color={canEdit ? '#4ade80' : COLORS.mutedLight}
								/>
								<Text
									style={[
										styles.rolePillText,
										{ color: canEdit ? '#4ade80' : COLORS.mutedLight },
									]}
								>
									{canEdit ? 'Editing enabled' : 'Read only'}
								</Text>
							</View>
							<Text style={styles.countText}>
								{sortedDraft.length} {sortedDraft.length === 1 ? 'item' : 'items'}
							</Text>
						</View>
						<Button
							title={minimal ? 'Full view' : 'Minimal view'}
							variant="secondary"
							size="sm"
							icon={minimal ? 'list-outline' : 'contract-outline'}
							onPress={() => setMinimal((value) => !value)}
						/>
					</View>

					{canEdit && todos.some((item) => item.refs?.aniworld || item.refs?.sto) &&
						<Button title="Rescrape all items" size="sm" variant="outline"
							disabled={saving || dirty || !!conflict || !!todosError} onPress={() => setRetryAll(true)} />}
					{changes && !saving ? (
						<View style={styles.toolbar}>
							<Text style={[styles.toolbarLeft, styles.countText]}>
								{conflict ? 'The shared list changed. Discard local edits to load the latest version.' : 'Local edits'}
							</Text>
							<Button title="Discard edits" variant="outline" size="sm" onPress={() => {
								setChanges(null);
								setEditingID(null);
								setLocalError('');
							}} />
						</View>
					) : null}
					{localError || todosError ? (
						<View style={styles.errorBanner}>
							<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
							<Text style={styles.errorText}>{localError || todosError}</Text>
						</View>
					) : null}

					{todosLoading && !initialized ? (
						<View style={styles.loadingBox}>
							<ActivityIndicator color={COLORS.accent} />
							<Text style={styles.loadingText}>Loading todo list…</Text>
						</View>
					) : !sortedDraft.length && todosError ? (
						<ErrorView
							title="Could not load the todo list"
							message={todosError}
							onRetry={() => fetchTodos()}
						/>
					) : sortedDraft.length === 0 ? (
						<EmptyState
							icon="checkbox-outline"
							title="The todo list is empty"
							description={
								canEdit
									? 'Add the first item to plan the next archive task with your team.'
									: 'No items have been added to the shared todo board yet.'
							}
							actionLabel={canEdit ? 'Add item' : undefined}
							actionIcon={canEdit ? 'add' : undefined}
							onAction={canEdit ? addItem : undefined}
						/>
					) : (
						<View style={styles.list}>
							{sortedDraft.map((item, index) => {
								const isEditing = canEdit && editingID === item.ID;
								const ownsItem = admin || item.creator === user?.UUID;
								const { cover, coverage, total } = todoMetadata(item);
								const scrapeEntries = Object.entries(item.scrapingInfo ?? {});
								return (
									<View key={item.ID} style={styles.itemCard}>
										<View style={styles.itemTop}>
											{!minimal && !isEditing && !!cover &&
												<Image source={{ uri: todoCoverUrl(cover) }} style={{ width: 52, height: 75, borderRadius: 6 }} />}
											<View style={styles.orderPill}>
												<Text style={styles.orderText}>{index + 1}</Text>
											</View>
											{isEditing ? (
												<View style={styles.editFields}>
													<TextInput
														value={item.name}
														onChangeText={(value) =>
															updateItem(item.ID, { name: value })
														}
														placeholder="Todo name"
														maxLength={128}
														placeholderTextColor={COLORS.muted}
														style={styles.input}
														selectionColor={COLORS.accent}
													/>
													<TextInput
														value={item.categorie ?? ''}
														onChangeText={(value) =>
															updateItem(item.ID, { categorie: value })
														}
														placeholder="Category"
														maxLength={16}
														placeholderTextColor={COLORS.muted}
														style={styles.input}
														selectionColor={COLORS.accent}
													/>
													{admin && accounts.length > 0 && <>
														<Text style={styles.creatorText}>Creator</Text>
														<View style={styles.refsRow}>
															{accounts.map((account) => <Button key={account.UUID} size="sm"
																title={account.username} variant={account.UUID === item.creator ? 'primary' : 'outline'}
																onPress={() => updateItem(item.ID, { creator: account.UUID })} />)}
														</View>
													</>}
													{['aniworld', 'sto'].map((refKey) => (
														<TextInput
															key={refKey}
															value={item.refs?.[refKey] ?? ''}
															onChangeText={(value) =>
																updateRef(item.ID, refKey, value)
															}
															placeholder={`${refKey} URL`}
															placeholderTextColor={COLORS.muted}
															style={styles.input}
															selectionColor={COLORS.accent}
															autoCapitalize="none"
														/>
													))}
												</View>
											) : (
												<View style={styles.itemText}>
													<Text style={styles.itemTitle} numberOfLines={2}>
														{item.name || 'Untitled item'}
													</Text>
													<View style={styles.metaRow}>
														{item.categorie ? (
															<View style={styles.categoryPill}>
																<Text style={styles.categoryText}>
																	{item.categorie}
																</Text>
															</View>
														) : null}
														{!minimal && canEdit && item.creator ? (
															<Text style={styles.creatorText} numberOfLines={1}>
																by {accounts.find((account) => account.UUID === item.creator)?.username ?? item.creator}
															</Text>
														) : null}
													</View>
												</View>
											)}
										</View>

										{canEdit ? (
											<View style={styles.itemActions}>
												<Pressable
													accessibilityRole="button"
													accessibilityLabel="Move item up"
													disabled={index === 0}
													onPress={() => moveItem(index, -1)}
													style={[
														styles.iconAction,
														index === 0 && styles.iconActionDisabled,
													]}
												>
													<Ionicons
														name="arrow-up-outline"
														size={17}
														color={COLORS.textSecondary}
													/>
												</Pressable>
												<Pressable
													accessibilityRole="button"
													accessibilityLabel="Move item down"
													disabled={index === sortedDraft.length - 1}
													onPress={() => moveItem(index, 1)}
													style={[
														styles.iconAction,
														index === sortedDraft.length - 1 &&
															styles.iconActionDisabled,
													]}
												>
													<Ionicons
														name="arrow-down-outline"
														size={17}
														color={COLORS.textSecondary}
													/>
												</Pressable>
												{ownsItem && <Pressable
													accessibilityRole="button"
													accessibilityLabel={
														isEditing ? 'Finish editing item' : 'Edit item'
													}
													onPress={() =>
														setEditingID(isEditing ? null : item.ID)
													}
													style={styles.iconAction}
												>
													<Ionicons
														name={isEditing ? 'checkmark' : 'create-outline'}
														size={17}
														color={isEditing ? '#4ade80' : COLORS.info}
													/>
												</Pressable>}
												{ownsItem && <Pressable
													accessibilityRole="button"
													accessibilityLabel="Delete item"
													onPress={() => removeItem(item.ID)}
													style={[styles.iconAction, styles.iconActionDanger]}
												>
													<Ionicons
														name="trash-outline"
														size={17}
														color="#ff6b76"
													/>
												</Pressable>}
												{admin && index > 1 && <Button title="Top" size="sm" variant="secondary" onPress={() => moveItem(index, -index)} />}
												{index < sortedDraft.length - 2 && <Button title="Bottom" size="sm" variant="secondary"
													onPress={() => moveItem(index, sortedDraft.length - 1 - index)} />}
												{admin && !created[item.ID] && <Button title="Create series" size="sm" variant="outline"
													disabled={dirty || saving || !!conflict || !item.name.trim()} onPress={() => setCreating(item)} />}
											</View>
										) : null}
										{!!created[item.ID] && <Text selectable style={styles.scrapeText}>{created[item.ID]}</Text>}
										{!minimal && total > 0 && <View style={styles.refsRow}>
											<Text style={styles.scrapeText}>{total} episodes</Text>
											{coverage.map((label) => <Text style={styles.categoryText} key={label}>{label}</Text>)}
										</View>}

										{admin && !minimal && Object.keys(item.refs ?? {}).length > 0 ? (
											<View style={styles.refsRow}>
												{Object.entries(item.refs ?? {})
													.filter(([, value]) => Boolean(value))
													.map(([key, value]) => (
														<Pressable key={key} style={styles.refPill} accessibilityRole="link"
															disabled={!/^https?:\/\//i.test(value)}
															onPress={() => Linking.openURL(value).catch(() => setLocalError('Could not open link.'))}>
															<Ionicons
																name="link-outline"
																size={12}
																color={COLORS.mutedLight}
															/>
															<Text
																style={styles.refText}
																numberOfLines={1}
															>
																{key}: {value}
															</Text>
														</Pressable>
													))}
											</View>
										) : null}

										{!minimal && scrapeEntries.length > 0 ? (
											<View style={styles.scrapeBox}>
												{scrapeEntries.map(([key, info]) => (
													<View key={key}>
													<Text
														style={[
															styles.scrapeText,
															info?.state === 'error' && {
																color: '#ff6b76',
															},
														]}
													>
														{key}: {info?.state || 'unknown'}
														{info?.message ? ` — ${info.message}` : ''}
														{info?.scrapedAt ? ` · ${formatDateTime(info.scrapedAt)}` : ''}
													</Text>
													{canEdit && !!item.refs?.[key] && <Button title={`Rescrape ${key}`} variant="outline"
														size="sm" disabled={saving || dirty || !!conflict || !!todosError}
														onPress={() => handleSave(draft.map((row) => row.ID !== item.ID ? row : {
															...row, scrapingInfo: { ...row.scrapingInfo, [key]: undefined },
														}))} />}
													</View>
												))}
											</View>
										) : null}
									</View>
								);
							})}
						</View>
					)}

					{canEdit ? (
						<View style={styles.footerActions}>
							<Button
								title="Add item"
								variant="secondary"
								icon="add"
								onPress={addItem}
								style={styles.footerButton}
							/>
							<Button
								title={dirty ? 'Save changes' : 'Saved'}
								variant="primary"
								icon="save-outline"
								loading={saving}
								disabled={!dirty || saving || !!conflict || !!todosError}
								onPress={() => handleSave()}
								style={styles.footerButton}
							/>
						</View>
					) : null}
				</ScrollView>
				<ConfirmModal visible={!!creating} title="Create series?"
					message={`Add ${creating?.name ?? ''} to the library as a disabled series? The todo will stay on this board.`}
					loading={saving} onCancel={() => setCreating(null)} onConfirm={createSeries} />
				<ConfirmModal visible={retryAll} title="Rescrape all items?"
					message="Request new metadata for every linked item on this board."
					loading={saving} onCancel={() => setRetryAll(false)} onConfirm={() => {
						setRetryAll(false);
						void handleSave(draft.map((item) => ({ ...item, scrapingInfo: undefined })));
					}} />
			</SafeAreaView>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	content: { padding: 16, paddingBottom: 44 },
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		marginBottom: 12,
	},
	toolbarLeft: { flex: 1, gap: 5 },
	rolePill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		alignSelf: 'flex-start',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 9,
		paddingVertical: 4,
	},
	rolePillText: { fontSize: 11, fontWeight: '700' },
	countText: { color: COLORS.mutedLight, fontSize: 12.5, marginLeft: 2 },
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: 'rgba(255,107,118,0.3)',
		padding: 11,
		marginBottom: 12,
	},
	errorText: { color: '#ff9aa2', fontSize: 12.5, flex: 1 },
	loadingBox: { alignItems: 'center', paddingVertical: 40, gap: 10 },
	loadingText: { color: COLORS.mutedLight, fontSize: 13 },
	list: { gap: 10 },
	itemCard: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 13,
	},
	itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
	orderPill: {
		minWidth: 27,
		height: 27,
		borderRadius: 9,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 6,
	},
	orderText: { color: COLORS.accent, fontSize: 12, fontWeight: '800' },
	itemText: { flex: 1, minWidth: 0 },
	itemTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
	metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
	categoryPill: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 3,
	},
	categoryText: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
	creatorText: { color: COLORS.muted, fontSize: 11, flexShrink: 1 },
	editFields: { flex: 1, gap: 7 },
	input: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.border,
		color: COLORS.text,
		fontSize: 13,
		paddingHorizontal: 11,
		paddingVertical: 8,
	},
	itemActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10, marginLeft: 37 },
	iconAction: {
		width: 34,
		height: 34,
		borderRadius: 10,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	iconActionDisabled: { opacity: 0.35 },
	iconActionDanger: { borderColor: 'rgba(255,107,118,0.25)' },
	refsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
	refPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		maxWidth: '100%',
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	refText: { color: COLORS.mutedLight, fontSize: 10.5, flexShrink: 1 },
	scrapeBox: {
		marginTop: 9,
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.md,
		padding: 9,
		gap: 3,
	},
	scrapeText: { color: COLORS.mutedLight, fontSize: 11 },
	footerActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
	footerButton: { flex: 1 },
});
