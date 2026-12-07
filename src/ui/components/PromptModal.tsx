import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Text } from './Text';
import { TextField } from './TextField';

/** Cross-platform text prompt (Alert.prompt is iOS-only). */
export function PromptModal({
  visible,
  title,
  initialValue,
  confirmLabel = 'Save',
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  initialValue: string;
  confirmLabel?: string;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        {/* Mounted only while open, so every opening starts from `initialValue`. */}
        {visible && <PromptBody title={title} initialValue={initialValue} confirmLabel={confirmLabel} onCancel={onCancel} onSubmit={onSubmit} />}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PromptBody({
  title,
  initialValue,
  confirmLabel,
  onCancel,
  onSubmit,
}: {
  title: string;
  initialValue: string;
  confirmLabel: string;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}) {
  const { colors } = useTheme();
  const [value, setValue] = useState(initialValue);
  const submit = () => {
    if (value.trim()) onSubmit(value.trim());
  };
  return (
    <View style={[styles.sheet, { backgroundColor: colors.elevated }]}>
      <Text variant="headline">{title}</Text>
      <TextField autoFocus value={value} onChangeText={setValue} onSubmitEditing={submit} accessibilityLabel={title} onClear={() => setValue('')} />
      <View style={styles.row}>
        <Button label="Cancel" variant="secondary" flex onPress={onCancel} />
        <Button label={confirmLabel} flex disabled={!value.trim()} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  sheet: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
});
