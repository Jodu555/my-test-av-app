import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';
import type { ActionResult } from '@/hooks/useStore';
import type { Series, SeriesEditInput } from '@/types';

interface SeriesEditPanelProps {
	series: Series;
	saving: boolean;
	onCancel: () => void;
	onSave: (input: SeriesEditInput) => Promise<ActionResult> | void;
}

const REF_KEYS = ['aniworld', 'zoro', 'sto'] as const;

export function SeriesEditPanel({ series, saving, onCancel, onSave }: SeriesEditPanelProps) {
	const [title, setTitle] = useState('');
	const [startDate, setStartDate] = useState('');
	const [endDate, setEndDate] = useState('');
	const [tags, setTags] = useState('');
	const [description, setDescription] = useState('');
	const [image, setImage] = useState(false);
	const [imageURL, setImageURL] = useState('');
	const [refs, setRefs] = useState<Record<string, string>>({});
	const [error, setError] = useState('');

	useEffect(() => {
		setTitle(series.infos?.title || series.title || '');
		setStartDate(series.infos?.startDate || '');
		setEndDate(series.infos?.endDate || '');
		setTags((series.tags ?? []).join(', '));
		setDescription(series.infos?.description || '');
		setImage(Boolean(series.infos?.image));
		setImageURL(series.infos?.imageURL || '');
		const nextRefs: Record<string, string> = { ...(series.refs ?? {}) };
		for (const key of REF_KEYS) nextRefs[key] = series.refs?.[key] || '';
		setRefs(nextRefs);
		setError('');
	}, [series]);

	const handleSave = async () => {
		const cleanTitle = title.trim();
		if (!cleanTitle) {
			setError('Title is required.');
			return;
		}
		setError('');
		const cleanRefs: Record<string, string> = { ...(series.refs ?? {}) };
		for (const key of REF_KEYS) cleanRefs[key] = (refs[key] || '').trim();
		const result = await onSave({
			// The server schema does not accept `infos.title`; title lives at top level.
			title: cleanTitle,
			tags: tags
				.split(',')
				.map((tag) => tag.trim())
				.filter((tag) => tag.length > 0),
			refs: cleanRefs,
			infos: {
				startDate: startDate.trim(),
				endDate: endDate.trim(),
				description: description.trim(),
				image,
				imageURL: imageURL.trim(),
			},
		});
		if (result && !result.ok) {
			setError(result.error || 'Could not save series changes.');
		}
	};

	return (
		<View style={styles.card}>
			<View style={styles.header}>
				<View style={styles.headerIcon}>
					<Ionicons name="create-outline" size={18} color={COLORS.accent} />
				</View>
				<View style={styles.headerText}>
					<Text style={styles.heading}>Edit series info</Text>
					<Text style={styles.subheading}>Changes are visible to everyone.</Text>
				</View>
			</View>

			<Text style={styles.label}>Title</Text>
			<TextInput
				value={title}
				onChangeText={setTitle}
				placeholder="Series title"
				placeholderTextColor={COLORS.muted}
				style={styles.input}
				editable={!saving}
			/>

			<View style={styles.row}>
				<View style={styles.half}>
					<Text style={styles.label}>Start date</Text>
					<TextInput
						value={startDate}
						onChangeText={setStartDate}
						placeholder="YYYY-MM-DD"
						placeholderTextColor={COLORS.muted}
						style={styles.input}
						editable={!saving}
					/>
				</View>
				<View style={styles.half}>
					<Text style={styles.label}>End date</Text>
					<TextInput
						value={endDate}
						onChangeText={setEndDate}
						placeholder="YYYY-MM-DD"
						placeholderTextColor={COLORS.muted}
						style={styles.input}
						editable={!saving}
					/>
				</View>
			</View>

			<Text style={styles.label}>Tags (comma separated)</Text>
			<TextInput
				value={tags}
				onChangeText={setTags}
				placeholder="Action, Drama, 2024"
				placeholderTextColor={COLORS.muted}
				style={styles.input}
				editable={!saving}
			/>

			<Text style={styles.label}>Description</Text>
			<TextInput
				value={description}
				onChangeText={setDescription}
				placeholder="Series description"
				placeholderTextColor={COLORS.muted}
				style={[styles.input, styles.multiline]}
				multiline
				textAlignVertical="top"
				editable={!saving}
			/>

			<Text style={styles.sectionLabel}>References</Text>
			{REF_KEYS.map((key) => (
				<TextInput
					key={key}
					value={refs[key] || ''}
					onChangeText={(value) => setRefs((current) => ({ ...current, [key]: value }))}
					placeholder={key}
					placeholderTextColor={COLORS.muted}
					autoCapitalize="none"
					autoCorrect={false}
					style={styles.input}
					editable={!saving}
				/>
			))}

			<Pressable
				accessibilityRole="checkbox"
				accessibilityState={{ checked: image }}
				onPress={() => setImage((value) => !value)}
				style={styles.checkRow}
			>
				<View style={[styles.checkbox, image && styles.checkboxChecked]}>
					{image ? <Ionicons name="checkmark" size={14} color={COLORS.white} /> : null}
				</View>
				<Text style={styles.checkLabel}>Has image</Text>
			</Pressable>

			<Text style={styles.label}>Image URL</Text>
			<TextInput
				value={imageURL}
				onChangeText={setImageURL}
				placeholder="https://…"
				placeholderTextColor={COLORS.muted}
				autoCapitalize="none"
				autoCorrect={false}
				style={styles.input}
				editable={!saving}
			/>

			{error ? (
				<View style={styles.errorRow}>
					<Ionicons name="alert-circle-outline" size={16} color="#ff6b76" />
					<Text style={styles.errorText}>{error}</Text>
				</View>
			) : null}

			<View style={styles.actions}>
				<Button
					title="Save changes"
					icon="checkmark-outline"
					variant="primary"
					size="md"
					loading={saving}
					disabled={saving}
					onPress={() => {
						void handleSave();
					}}
					style={styles.actionButton}
				/>
				<Button
					title="Cancel"
					icon="close-outline"
					variant="secondary"
					size="md"
					disabled={saving}
					onPress={onCancel}
					style={styles.actionButton}
				/>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		marginHorizontal: 16,
		marginTop: 12,
		padding: 14,
		borderRadius: RADIUS.xl,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		marginBottom: 14,
	},
	headerIcon: {
		width: 36,
		height: 36,
		borderRadius: 11,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerText: {
		flex: 1,
	},
	heading: {
		color: COLORS.text,
		fontSize: 16,
		fontWeight: '800',
	},
	subheading: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		marginTop: 2,
	},
	label: {
		color: COLORS.mutedLight,
		fontSize: 11,
		fontWeight: '700',
		marginBottom: 6,
		marginTop: 10,
	},
	sectionLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.7,
		textTransform: 'uppercase',
		marginTop: 16,
		marginBottom: 2,
	},
	input: {
		minHeight: 42,
		paddingHorizontal: 11,
		paddingVertical: 9,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
		color: COLORS.text,
		fontSize: 13.5,
		marginBottom: 8,
	},
	multiline: {
		minHeight: 94,
	},
	row: {
		flexDirection: 'row',
		gap: 10,
	},
	half: {
		flex: 1,
	},
	checkRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginTop: 6,
		marginBottom: 4,
	},
	checkbox: {
		width: 22,
		height: 22,
		borderRadius: 6,
		borderWidth: 1.5,
		borderColor: COLORS.borderStrong,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	checkboxChecked: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	checkLabel: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '600',
	},
	errorRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
		marginTop: 8,
		padding: 9,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.accentSoft,
		borderWidth: 1,
		borderColor: 'rgba(229,9,26,0.3)',
	},
	errorText: {
		flex: 1,
		color: '#ff8a93',
		fontSize: 12,
		lineHeight: 17,
	},
	actions: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 16,
	},
	actionButton: {
		flex: 1,
	},
});
