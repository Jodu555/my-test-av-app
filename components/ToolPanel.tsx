import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';

export const sensitiveKey = /pass(word)?$|token|secret|verifycode|authorization|apikey/i;

export function Details({ value }: { value: unknown }) {
	const text = JSON.stringify(value, (key, item) => sensitiveKey.test(key) ? '[hidden]' : item, 2);
	return <Text selectable style={panel.detail}>{text}</Text>;
}

export function Disclosure({ title, summary, children }: {
	title: string; summary?: string; children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	return (
		<View style={panel.card}>
			<Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
				onPress={() => setOpen(!open)} style={panel.row}>
				<View style={{ flex: 1 }}>
					<Text style={panel.label}>{title}</Text>
					{summary ? <Text style={panel.text}>{summary}</Text> : null}
				</View>
				<Text style={panel.label}>{open ? '−' : '+'}</Text>
			</Pressable>
			{open ? children : null}
		</View>
	);
}

export function Field({ label, value, change, multiline = false }: {
	label: string; value: string; change: (value: string) => void; multiline?: boolean;
}) {
	return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={COLORS.mutedLight}
		autoCapitalize="none" autoCorrect={false} style={[panel.input, multiline && { minHeight: 100 }]}
		multiline={multiline} value={value} onChangeText={change} />;
}

export function Records<T>({ items, describe, render }: {
	items: T[]; describe: (item: T) => string; render: (item: T, index: number) => ReactNode;
}) {
	const [query, setQuery] = useState('');
	const [count, setCount] = useState(30);
	const term = query.trim().toLowerCase();
	const matches = term ? items.filter((item) => describe(item).toLowerCase().includes(term)) : items;
	return <>
		<Field label="Filter records" value={query} change={(text) => { setQuery(text); setCount(30); }} />
		<Text style={panel.text}>{matches.length} of {items.length} records</Text>
		{matches.slice(0, count).map(render)}
		{matches.length > count && <Button title="Show more" variant="outline" onPress={() => setCount(count + 30)} />}
	</>;
}

export const panel = StyleSheet.create({
	content: { padding: 16, gap: 12, paddingBottom: 42, maxWidth: 850, alignSelf: 'center', width: '100%' },
	title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
	label: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
	text: { color: COLORS.mutedLight, lineHeight: 20, fontSize: 13 },
	detail: { color: COLORS.textSecondary, lineHeight: 19, fontSize: 13 },
	error: { color: '#ff9aa2', lineHeight: 20 },
	card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, padding: 14, gap: 10,
		borderWidth: 1, borderColor: COLORS.border },
	row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
	input: { color: COLORS.text, backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.md,
		padding: 12, borderWidth: 1, borderColor: COLORS.border },
});
