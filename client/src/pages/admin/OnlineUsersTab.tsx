import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Activity, Loader2, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminPagination } from "./AdminPagination";

const PAGE_SIZE = 25;

interface OnlineUser {
  id: number;
  email: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  lastActiveAt: string | null;
}

interface OnlineUsersResponse {
  users: OnlineUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  checkedAt: string;
  windowSeconds: number;
}

function formatLastSeen(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

export function OnlineUsersTab() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch, isFetching } = useQuery<OnlineUsersResponse>({
    queryKey: ["/api/admin/online-users", page, PAGE_SIZE],
    queryFn: async () => {
      const response = await fetch(`/api/admin/online-users?page=${page}&pageSize=${PAGE_SIZE}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load online users");
      return response.json();
    },
    refetchInterval: 15_000,
  });
  useEffect(() => {
    const totalPages = data?.totalPages ?? 0;
    if (page > Math.max(1, totalPages)) setPage(Math.max(1, totalPages));
  }, [data?.totalPages, page]);
  const users = data?.users ?? [];
  const total = data?.total ?? 0;
  const windowMinutes = Math.max(1, Math.round((data?.windowSeconds ?? 120) / 60));

  return (
    <Card data-testid="online-users-panel">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Online now
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary" data-testid="online-users-count">
                {isLoading ? "…" : total.toLocaleString()}
              </span>
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Signed-in users active within the last {windowMinutes} minutes.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10" aria-label="Loading online users">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <p className="py-8 text-center text-sm text-destructive" role="alert">
            Could not load online users. Try refreshing.
          </p>
        ) : total === 0 ? (
          <div className="py-10 text-center text-muted-foreground">
            <Users className="mx-auto mb-3 h-8 w-8 opacity-60" />
            <p>No signed-in users have been active recently.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="px-2 py-3 font-medium">User</th>
                  <th className="px-2 py-3 font-medium">Email</th>
                  <th className="px-2 py-3 text-right font-medium">Last active</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b last:border-0" data-testid={`online-user-${user.id}`}>
                    <td className="px-2 py-3">
                      <Link
                        href={`/u/${user.username}`}
                        className="inline-flex max-w-full flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        aria-label={`View ${user.name}, @${user.username}, profile`}
                        data-testid={`online-user-profile-${user.id}`}
                      >
                        <span className="font-medium text-foreground hover:text-primary hover:underline">
                          {user.name}
                        </span>
                        <span className="text-xs text-muted-foreground hover:underline">
                          @{user.username}
                        </span>
                      </Link>
                    </td>
                    <td className="px-2 py-3 text-muted-foreground">{user.email}</td>
                    <td className="px-2 py-3 text-right tabular-nums text-muted-foreground">
                      {formatLastSeen(user.lastActiveAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && !isError && total > 0 && (
          <AdminPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
            disabled={isFetching}
          />
        )}
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-block h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
          Automatically updates every 15 seconds while this tab is open.
        </p>
      </CardContent>
    </Card>
  );
}
