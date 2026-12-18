import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
	KeyboardAvoidingView,
	Modal,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';

interface PlaylistFormModalProps {
	visible: boolean;
	title: string;
	subtitle?: string;
	submitLabel: string;
	initialName?: string;
	initialDescription?: string;
	loading?: boolean;
	error?: string;
	onClose: () => void;
	onSubmit: (name: string, description: string) => void;
}

export function PlaylistFormModal({
	visible,
	title,
	subtitle,
	submitLabel,
	initialName = '',
	initialDescription = '',
	loading = false,
	error,
	onClose,
	onSubmit,
}: PlaylistFormModalProps) {
	const [name, setName] = useState(initialName);
	const [description, setDescription] = useState(initialDescription);
	const [nameError, setNameError] = useState<string | undefined>();
	const [descriptionError, setDescriptionError] = useState<string | undefined>();

	useEffect(() => {
		if (visible) {
			setName(initialName);
			setDescription(initialDescription);
			setNameError(undefined);
			setDescriptionError(undefined);
		}
	}, [visible, initialName, initialDescription]);

	const handleSubmit = () => {
		const trimmedName = name.trim();
		const trimmedDescription = description.trim();
		let valid = true;

		if (trimmedName.length < 3 || trimmedName.length > 64) {
			setNameError('Name must be between 3 and 64 characters.');
			valid = false;
		} else {
			setNameError(undefined);
		}

		if (trimmedDescription.length > 256) {
			setDescriptionError('Description must be 256 characters or fewer.');
			valid = false;
		} else {
			setDescriptionError(undefined);
		}

		if (valid) onSubmit(trimmedName, trimmedDescription);
	};

	return (
		<Modal
			visible={visible}
			transparent
			animationType="fade"
			statusBarTranslucent
			onRequestClose={() => {
				if (!loading) onClose();
			}}
		>
			<KeyboardAvoidingView
				style={styles.flex}
				behavior={Platform.OS === 'ios' ? 'padding' : undefined}
			>
				<View style={styles.overlay}>
					<Pressable
						style={StyleSheet.absoluteFill}
						accessibilityLabel="Close dialog"
						onPress={() => {
							if (!loading) onClose();
						}}
					/>
					<View style={styles.card}>
						<View style={styles.header}>
							<View style={styles.headerText}>
								<Text style={styles.title}>{title}</Text>
								{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
							</View>
							<IconButton
								name="close"
								variant="ghost"
								accessibilityLabel="Close"
								disabled={loading}
								onPress={onClose}
							/>
						</View>

						<TextField
							label="Playlist name"
							value={name}
							onChangeText={(value) => {
								setName(value);
								if (nameError) setNameError(undefined);
							}}
							placeholder="e.g. Weekend binges"
							maxLength={80}
							error={nameError}
							editable={!loading}
							returnKeyType="next"
						/>

						<TextField
							label="Description (optional)"
							value={description}
							onChangeText={(value) => {
								setDescription(value);
								if (descriptionError) setDescriptionError(undefined);
							}}
							placeholder="What is this playlist about?"
							multiline
							maxLength={300}
							error={descriptionError}
							hint={`${description.trim().length}/256 characters`}
							editable={!loading}
						/>

						{error ? (
							<View style={styles.errorBanner}>
								<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
								<Text style={styles.errorText}>{error}</Text>
							</View>
						) : null}

						<View style={styles.actions}>
							<Button
								title="Cancel"
								variant="outline"
								onPress={onClose}
								disabled={loading}
								style={styles.actionButton}
							/>
							<Button
								title={submitLabel}
								variant="primary"
								loading={loading}
								onPress={handleSubmit}
								style={styles.actionButton}
							/>
						</View>
					</View>
				</View>
			</KeyboardAvoidingView>
		</Modal>
	);
}

const styles = StyleSheet.create({
	flex: {
		flex: 1,
	},
	overlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		justifyContent: 'center',
		padding: 18,
	},
	card: {
		width: '100%',
		maxWidth: 440,
		alignSelf: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		marginBottom: 16,
	},
	headerText: {
		flex: 1,
		paddingRight: 8,
	},
	title: {
		color: COLORS.text,
		fontSize: 19,
		fontWeight: '800',
	},
	subtitle: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 18,
		marginTop: 4,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.sm,
		paddingHorizontal: 10,
		paddingVertical: 8,
		marginBottom: 12,
	},
	errorText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
	actions: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 4,
	},
	actionButton: {
		flex: 1,
	},
});
