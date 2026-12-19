/**
 * PROTOTYPE: the Team tab's first screen. It opens on your Team's Lineup, in one of three variants,
 * or on today's Team list ("0") for comparison. The glass top bar carries "Your Teams".
 */
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenState } from "@/components/screen";
import { TeamsListScreen } from "../../screens/TeamsListScreen";
import { StadiumBackdrop } from "../prototype-shell/Backdrop";
import { NoTeam, SaveBar, TeamTopBar, TOP_BAR } from "./parts";
import { PickPlayerSheet, YourTeamsSheet } from "./sheets";
import { TeamSwitcher } from "./Switcher";
import { useTeamTabData } from "./useTeamTabData";
import { useTeamVariant } from "./variant";
import { VariantCarousel, VariantPitch, VariantReveal } from "./variants";

export function TeamTabScreen(props: any) {
  const { variant } = useTeamVariant();
  const navigation = useNavigation<any>();
  React.useLayoutEffect(() => {
    navigation.setOptions({ headerShown: variant === "0" });
  }, [navigation, variant]);

  if (variant === "0") {
    return (
      <View style={{ flex: 1 }}>
        <TeamsListScreen {...props} />
        <TeamSwitcher />
      </View>
    );
  }
  return <LineupTab />;
}

function LineupTab() {
  const { variant } = useTeamVariant();
  const insets = useSafeAreaInsets();
  const d = useTeamTabData();
  const [picking, setPicking] = React.useState<string | null>(null);
  const [yourTeams, setYourTeams] = React.useState(false);
  const Body = variant === "B" ? VariantReveal : variant === "C" ? VariantCarousel : VariantPitch;

  const content = (() => {
    if (d.teamsQuery.isPending || (d.activeId && d.teamQuery.isPending)) {
      return <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />;
    }
    if (d.teamsQuery.isError || d.teamQuery.isError) {
      return <ScreenState state="error" onRetry={() => void d.refresh()} />;
    }
    if (!d.team) return <NoTeam d={d} />;
    return <Body d={d} onPick={setPicking} picking={picking} />;
  })();

  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + TOP_BAR + 16,
          paddingBottom: d.dirty ? 96 : 40,
          paddingHorizontal: 16,
          gap: 22,
        }}
        scrollIndicatorInsets={{ top: TOP_BAR }}
        refreshControl={
          <RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor={colors.brand} progressViewOffset={insets.top + TOP_BAR} />
        }
      >
        {content}
      </ScrollView>
      <TeamTopBar d={d} onYourTeams={() => setYourTeams(true)} />
      <SaveBar d={d} bottom={12} />
      <TeamSwitcher raised={d.dirty} />
      <PickPlayerSheet d={d} positionCode={picking} onClose={() => setPicking(null)} />
      <YourTeamsSheet d={d} open={yourTeams} onClose={() => setYourTeams(false)} />
    </View>
  );
}
