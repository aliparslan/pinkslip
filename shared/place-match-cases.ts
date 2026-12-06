/** Cases both copies of the place rule must agree on: the filler inside
 * apps/native/autofill/form-filler.ts and read-back in worker/apply/read-back.ts. */
export interface PlaceMatchCase {
  wanted: string;
  label: string;
  matches: boolean;
}

export const PLACE_MATCH_CASES: PlaceMatchCase[] = [
  { wanted: "NYC", label: "Nycklebyn, Vastra Gotaland, Sweden", matches: false },
  { wanted: "NYC", label: "Nychum, Queensland, Australia", matches: false },
  { wanted: "NYC", label: "Nychalakh, Sakha, Russia", matches: false },
  { wanted: "NYC", label: "New York, New York, United States", matches: true },
  { wanted: "New York, NY", label: "New York, New York, United States", matches: true },
  { wanted: "New York, NY", label: "Newark, New Jersey", matches: false },
  { wanted: "Austin, TX", label: "Austin, Texas, United States", matches: true },
  { wanted: "Austin, TX", label: "Austin, Minnesota, United States", matches: false },
  { wanted: "Austin, TX", label: "Austin, United States", matches: true },
  { wanted: "San Francisco, CA", label: "San Francisco, California, United States", matches: true },
  { wanted: "Austin TX", label: "Austin, Texas, United States", matches: true },
  { wanted: "New York NY", label: "New York, New York, United States", matches: true },
  { wanted: "Austin Texas", label: "Austin, Texas, United States", matches: true },
  { wanted: "Toronto, ON", label: "Toronto, Ontario, Canada", matches: true },
  { wanted: "Vancouver, BC", label: "Vancouver, British Columbia, Canada", matches: true },
  { wanted: "Sydney, NSW", label: "Sydney, New South Wales, Australia", matches: true },
  { wanted: "Sydney NSW", label: "Sydney, New South Wales, Australia", matches: true },
  { wanted: "Toronto, Canada", label: "Toronto, Ontario, Canada", matches: true },
  { wanted: "Toronto, Canada", label: "Toronto, United States", matches: false },
];
