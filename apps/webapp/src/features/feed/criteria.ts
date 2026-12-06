export * from "@pinkslip/core/feed-criteria";
import type { FeedSearch } from "@pinkslip/core/feed-criteria";

let lastFeedSearch: FeedSearch = {};

export const rememberFeedSearch = (search: FeedSearch) => { lastFeedSearch = search; };
export const rememberedFeedSearch = (): FeedSearch => lastFeedSearch;
