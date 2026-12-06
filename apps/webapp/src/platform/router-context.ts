import type { ApiClient } from "@pinkslip/core/api";
import type { QueryClient } from "@tanstack/react-query";

export interface RouterContext {
  api: ApiClient;
  queryClient: QueryClient;
}
