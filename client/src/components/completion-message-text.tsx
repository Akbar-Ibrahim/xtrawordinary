import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCompletionMessageSelection } from "@/lib/completion-messages";

type RandomCompletionMessageResponse = {
  message: string | null;
};

export function CompletionMessageText({ message }: { message: string }) {
  const requestId = useId();
  const selection = getCompletionMessageSelection(message);
  const query = useQuery({
    queryKey: ["/api/completion-messages/random", message, selection, requestId],
    enabled: Boolean(selection),
    queryFn: async (): Promise<RandomCompletionMessageResponse> => {
      const params = new URLSearchParams(
        selection?.kind === "performance"
          ? { performanceTier: selection.performanceTier }
          : { outcome: selection?.kind === "outcome" ? selection.outcome : "" },
      );
      const response = await fetch(`/api/completion-messages/random?${params.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Completion message lookup failed");
      return response.json() as Promise<RandomCompletionMessageResponse>;
    },
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  return <>{query.data?.message || message}</>;
}
