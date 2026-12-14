export const SWANGO_LEGAL_URLS = {
  termsOfUse: "https://aldeon.app/swango/eula",
  appleStandardEula: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
  privacyPolicy: "https://aldeon.app/swango/privacy",
  support: "https://aldeon.app/swango/support",
  deleteAccount: "https://aldeon.app/swango/delete-account",
} as const;

export interface TabBarLayoutMetrics {
  bottomInset: number;
  paddingTop: number;
  tabBarHeight: number;
  iconWidth: number;
  iconHeight: number;
  iconSize: number;
  iconMarginBottom: number;
  labelFontSize: number;
  labelLineHeight: number;
}

export function computeTabBarMetrics(rawBottomInset: number): TabBarLayoutMetrics {
  const bottomInset = Math.max(8, Math.round(rawBottomInset));
  const paddingTop = 8;
  const iconHeight = 30;
  const iconMarginBottom = 2;
  const labelLineHeight = 14;
  const tabBarHeight = paddingTop + iconHeight + iconMarginBottom + labelLineHeight + bottomInset + 6;

  return {
    bottomInset,
    paddingTop,
    tabBarHeight,
    iconWidth: 52,
    iconHeight,
    iconSize: 22,
    iconMarginBottom,
    labelFontSize: 11,
    labelLineHeight,
  };
}
