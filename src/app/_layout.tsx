import { DarkTheme, DefaultTheme, Slot, ThemeProvider, usePathname, router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React from "react";
import { useColorScheme } from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { TransitProvider, useTransit } from "@/services/transit-context";
import { canRoleAccessPath, homeForRole } from "@/services/auth-policy";

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <TransitProvider>
        <AnimatedSplashOverlay />
        <AuthGate />
      </TransitProvider>
    </ThemeProvider>
  );
}

function AuthGate() {
  const pathname = usePathname();
  const { authReady, authUser } = useTransit();
  const publicRoute = pathname === "/login" || pathname === "/register";
  const roleRoute = authUser ? canRoleAccessPath(authUser.role, pathname) : false;

  React.useEffect(() => {
    if (!authReady) return;
    if (!authUser && !publicRoute) {
      router.replace("/login");
      return;
    }
    if (authUser && publicRoute) {
      router.replace(homeForRole(authUser.role));
      return;
    }
    if (authUser && !roleRoute) {
      router.replace(homeForRole(authUser.role));
    }
  }, [authReady, authUser, pathname, publicRoute, roleRoute]);

  if (!authReady) return null;
  if (!authUser && !publicRoute) return null;
  if (authUser && publicRoute) return null;
  if (authUser && !roleRoute) return null;
  return <Slot />;
}
