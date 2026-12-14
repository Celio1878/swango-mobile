import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardToolbar } from "react-native-keyboard-controller";
import { useTheme } from "../../theme/ThemeContext";

/**
 * Opaque 6-digit hex KeyboardToolbar wrapper preventing translucent text bleed (Pitfall 3.14).
 */
export function AppKeyboardToolbar({ doneText }: { doneText?: string }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const label = doneText ?? t("common.done");

  const toolbarTheme = useMemo(() => {
    const palette = {
      primary: c.accentText,
      disabled: c.textMuted,
      background: c.bgSurface,
      ripple: c.accentSoft,
    };
    return { light: palette, dark: palette };
  }, [c.accentSoft, c.accentText, c.bgSurface, c.textMuted]);

  return (
    <KeyboardToolbar doneText={label} showArrows theme={toolbarTheme} opacity="FF">
      <KeyboardToolbar.Prev />
      <KeyboardToolbar.Next />
      <KeyboardToolbar.Done text={label} />
    </KeyboardToolbar>
  );
}
