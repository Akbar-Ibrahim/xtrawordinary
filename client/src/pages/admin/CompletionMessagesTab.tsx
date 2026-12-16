import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  COMPLETION_MESSAGE_OUTCOMES,
  COMPLETION_MESSAGE_PERFORMANCE_TIERS,
  type CompletionMessage,
  type CompletionMessageOutcome,
  type CompletionMessagePage,
  type CompletionMessagePerformanceTier,
} from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Pencil, ArchiveRestore, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

type Category = {
  label: string;
  performanceTier?: CompletionMessagePerformanceTier;
  outcome?: CompletionMessageOutcome;
};

const CATEGORIES: Category[] = [
  { label: "Under 20", performanceTier: "under-20" },
  { label: "20–49", performanceTier: "20-49" },
  { label: "50–69", performanceTier: "50-69" },
  { label: "70–100", performanceTier: "70-100" },
  { label: "Over 100", performanceTier: "over-100" },
  { label: "Pass / Win", outcome: "win" },
  { label: "Fail / Loss", outcome: "loss" },
];

const TIER_LABELS: Record<CompletionMessagePerformanceTier, string> = {
  "under-20": "Under 20",
  "20-49": "20–49",
  "50-69": "50–69",
  "70-100": "70–100",
  "over-100": "Over 100",
};

type EditorState = {
  id: number | null;
  message: string;
  performanceTier: CompletionMessagePerformanceTier | "";
  outcome: CompletionMessageOutcome | "";
};

function categoryQuery(category: Category, page: number, includeInactive: boolean): string {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: "25",
    includeInactive: String(includeInactive),
  });
  if (category.performanceTier) params.set("performanceTier", category.performanceTier);
  if (category.outcome) params.set("outcome", category.outcome);
  return params.toString();
}

export function CompletionMessagesTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const messagesQuery = useInfiniteQuery({
    queryKey: ["/api/admin/completion-messages", selectedCategory, includeInactive],
    initialPageParam: 1,
    queryFn: async ({ pageParam }): Promise<CompletionMessagePage> => {
      const response = await fetch(
        `/api/admin/completion-messages?${categoryQuery(selectedCategory, pageParam, includeInactive)}`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Could not load completion messages");
      return response.json() as Promise<CompletionMessagePage>;
    },
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });

  const refreshList = () => queryClient.invalidateQueries({
    queryKey: ["/api/admin/completion-messages"],
  });

  const saveMutation = useMutation({
    mutationFn: async (body: EditorState) => {
      const payload = {
        message: body.message.trim(),
        performanceTier: body.performanceTier || null,
        outcome: body.outcome || null,
      };
      return body.id === null
        ? apiRequest("POST", "/api/admin/completion-messages", payload)
        : apiRequest("PATCH", `/api/admin/completion-messages/${body.id}`, payload);
    },
    onSuccess: () => {
      setEditor(null);
      toast({ title: editor?.id === null ? "Message added" : "Message updated" });
      refreshList();
    },
    onError: () => toast({ title: "Could not save message", variant: "destructive" }),
  });

  const activeMutation = useMutation({
    mutationFn: async ({ id, active }: { id: number; active: boolean }) =>
      active
        ? apiRequest("PATCH", `/api/admin/completion-messages/${id}`, { isActive: true })
        : apiRequest("DELETE", `/api/admin/completion-messages/${id}`),
    onSuccess: (_result, variables) => {
      toast({ title: variables.active ? "Message restored" : "Message removed" });
      refreshList();
    },
    onError: () => toast({ title: "Could not update message", variant: "destructive" }),
  });

  const messages = messagesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const total = messagesQuery.data?.pages[0]?.total ?? 0;

  const startAdd = () => {
    setEditor({
      id: null,
      message: "",
      performanceTier: selectedCategory.performanceTier ?? "",
      outcome: selectedCategory.outcome ?? "",
    });
  };

  const startEdit = (message: CompletionMessage) => {
    setEditor({
      id: message.id,
      message: message.message,
      performanceTier: message.performanceTier ?? "",
      outcome: message.outcome ?? "",
    });
  };

  const saveEditor = () => {
    if (!editor?.message.trim()) {
      toast({ title: "Enter a completion message", variant: "destructive" });
      return;
    }
    if (!editor.performanceTier && !editor.outcome) {
      toast({ title: "Choose a tier or win/loss pool", variant: "destructive" });
      return;
    }
    saveMutation.mutate(editor);
  };

  return (
    <div className="space-y-5" data-testid="completion-messages-tab">
      <div>
        <h2 className="text-xl font-semibold">Completion Messages</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage performance tiers and the win/loss messages used by other games.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Completion message categories">
        {CATEGORIES.map((category) => {
          const selected =
            selectedCategory.performanceTier === category.performanceTier &&
            selectedCategory.outcome === category.outcome;
          return (
            <Button
              key={category.label}
              type="button"
              size="sm"
              variant={selected ? "default" : "outline"}
              aria-pressed={selected}
              onClick={() => {
                setSelectedCategory(category);
                setEditor(null);
              }}
              data-testid={`completion-category-${category.performanceTier ?? category.outcome}`}
            >
              {category.label}
            </Button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Input
            type="checkbox"
            className="h-4 w-4"
            checked={includeInactive}
            onChange={(event) => setIncludeInactive(event.target.checked)}
            data-testid="checkbox-include-removed-messages"
          />
          Include removed messages
        </label>
        <Button onClick={startAdd} disabled={editor !== null} data-testid="button-add-completion-message">
          <Plus className="h-4 w-4 mr-1" /> Add message
        </Button>
      </div>

      {editor && (
        <Card data-testid={editor.id === null ? "completion-message-add-form" : `completion-message-edit-${editor.id}`}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{editor.id === null ? "Add message" : "Edit message"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={editor.message}
              onChange={(event) => setEditor({ ...editor, message: event.target.value })}
              maxLength={1000}
              rows={3}
              aria-label="Completion message text"
              placeholder="Write a short message for the player"
              data-testid="textarea-completion-message"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span>Performance tier</span>
                <select
                  value={editor.performanceTier}
                  onChange={(event) => setEditor({
                    ...editor,
                    performanceTier: event.target.value as CompletionMessagePerformanceTier | "",
                  })}
                  className="w-full h-9 rounded-md border bg-background px-3"
                  data-testid="select-completion-performance-tier"
                >
                  <option value="">Not assigned</option>
                  {COMPLETION_MESSAGE_PERFORMANCE_TIERS.map((tier) => (
                    <option key={tier} value={tier}>{TIER_LABELS[tier]}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span>Win/loss pool</span>
                <select
                  value={editor.outcome}
                  onChange={(event) => setEditor({
                    ...editor,
                    outcome: event.target.value as CompletionMessageOutcome | "",
                  })}
                  className="w-full h-9 rounded-md border bg-background px-3"
                  data-testid="select-completion-outcome"
                >
                  <option value="">Not assigned</option>
                  {COMPLETION_MESSAGE_OUTCOMES.map((outcome) => (
                    <option key={outcome} value={outcome}>{outcome === "win" ? "Win" : "Loss"}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={saveEditor} disabled={saveMutation.isPending} data-testid="button-save-completion-message">
                {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                Save
              </Button>
              <Button variant="outline" onClick={() => setEditor(null)} disabled={saveMutation.isPending}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {messagesQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading messages…
        </div>
      ) : messagesQuery.isError ? (
        <Card>
          <CardContent className="py-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-destructive">Completion messages could not be loaded.</p>
            <Button variant="outline" onClick={() => messagesQuery.refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : messages.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No messages in this category yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3" aria-live="polite">
          <p className="text-xs text-muted-foreground" data-testid="text-completion-message-count">
            Showing {messages.length} of {total}
          </p>
          {messages.map((message) => (
            <Card key={message.id} data-testid={`completion-message-row-${message.id}`}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <p className={message.isActive ? "" : "text-muted-foreground line-through"}>
                    {message.message}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {message.performanceTier && <Badge variant="secondary">{TIER_LABELS[message.performanceTier]}</Badge>}
                    {message.outcome && <Badge variant="outline">{message.outcome === "win" ? "Win pool" : "Loss pool"}</Badge>}
                    {!message.isActive && <Badge variant="destructive">Removed</Badge>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(message)}
                    disabled={editor !== null || !message.isActive}
                    aria-label={`Edit message ${message.id}`}
                    data-testid={`button-edit-completion-message-${message.id}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {message.isActive ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => activeMutation.mutate({ id: message.id, active: false })}
                      disabled={activeMutation.isPending}
                      aria-label={`Remove message ${message.id}`}
                      data-testid={`button-remove-completion-message-${message.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => activeMutation.mutate({ id: message.id, active: true })}
                      disabled={activeMutation.isPending}
                      aria-label={`Restore message ${message.id}`}
                      data-testid={`button-restore-completion-message-${message.id}`}
                    >
                      <ArchiveRestore className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {messagesQuery.hasNextPage && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                onClick={() => messagesQuery.fetchNextPage()}
                disabled={messagesQuery.isFetchingNextPage}
                data-testid="button-load-more-completion-messages"
              >
                {messagesQuery.isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
