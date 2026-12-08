import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button, ListGroup, ListItem, SectionHeader } from "../../ui";
import { setWorkdayPages, useWorkdayPages } from "../apply/workday-pages";
import { setHaikuAnswers, useAnswerer } from "../apply/answer-model";
import { KitPage } from "./KitPage";
import { KitSection as Section, kitStyles } from "./KitSection";
import { EarlierTrials, JudgedTrials } from "./MotionTrials";

/** Kit: a section header whose count changes on a tap, to feel "Counts roll". */
function CountsRollDemo() {
  const [count, setCount] = useState(14);
  return <View>
    <SectionHeader title="Applied" count={count} first />
    <View style={[kitStyles.row, styles.demoButtons]}>
      <Button size="small" onPress={() => setCount((n) => Math.max(0, n - 1))}>One less</Button>
      <Button size="small" onPress={() => setCount((n) => n + 1)}>One more</Button>
      <Button size="small" onPress={() => setCount((n) => n + 9)}>Nine more</Button>
    </View>
  </View>;
}

/** Dev-only: what's still being judged, on top; sample screens and the
 * kit's parts are a tap away. */
export function RedesignGallery() {
  const workdayPages = useWorkdayPages();
  const haiku = useAnswerer() === "haiku";
  return <KitPage title="Kit" style={kitStyles.screen} contentStyle={kitStyles.content}>
    <Section title="Being judged · Dec 8" flush>
      <ListGroup footer="Lists without lines or cards, on a page, in a sheet and in a feed; and the tile for a company without a logo.">
        <ListItem title="Lines and boxes" accessory="chevron" onPress={() => router.push("/you/kit-lines")} />
      </ListGroup>
    </Section>

    <Section flush>
      <JudgedTrials />
    </Section>

    <Section title="Counts roll">
      <CountsRollDemo />
    </Section>

    <Section title="Applying" flush>
      <ListGroup footer={`Kept on this phone.${haiku ? " Claude reads your profile and each page's questions." : ""} Passwords and Submit stay yours.`}>
        <ListItem title="Fill Workday page by page" detail={workdayPages ? "Starts at sign-in, fills each page" : "Starts at the posting, first form only"}
          accessory="switch" selected={workdayPages} onToggle={setWorkdayPages} />
        <ListItem title="Claude answers" detail={haiku ? "Haiku answers each page" : "Rules, then Jev"}
          accessory="switch" selected={haiku} onToggle={setHaikuAnswers} />
      </ListGroup>
    </Section>

    <Section title="More" flush>
      <ListGroup>
        <ListItem title="Sample screens" accessory="chevron" onPress={() => router.push("/you/kit-screens")} />
        <ListItem title="Parts" accessory="chevron" onPress={() => router.push("/you/kit-parts")} />
      </ListGroup>
    </Section>

    <Section flush>
      <EarlierTrials />
    </Section>
  </KitPage>;
}

const styles = StyleSheet.create((theme) => ({
  demoButtons: { paddingHorizontal: theme.ui.size.gutter, paddingTop: theme.ui.space["2"] },
}));
