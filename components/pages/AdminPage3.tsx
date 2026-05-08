'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Shield,
  UserCog,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/apiClient';
import {
  AccountRequestStatus,
  AdminAccountRequest,
  AdminUser,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  getCurrentAccount,
  getSystemHealth,
  getSystemReady,
  listAdminAccountRequests,
  listAdminUsers,
  reviewAccountRequest,
  updateAdminUser,
} from '@/lib/api/admin';

type AdminTab = 'overview' | 'account-requests' | 'users';
type RequestStatusFilter = AccountRequestStatus | 'all';

interface ReviewDialogState {
  request: AdminAccountRequest;
  action: 'approve' | 'reject';
}

interface UserUpdateDialogState {
  user: AdminUser;
  role: UserRole;
  status: UserStatus;
}

const ACCOUNT_STATUS_OPTIONS: Array<{ label: string; value: RequestStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
];

function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError || (
    !!error
    && typeof error === 'object'
    && 'code' in error
    && 'status' in error
  );
}

function formatError(error: unknown) {
  if (isApiError(error)) {
    return `${error.code}: ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function statusBadgeVariant(status: string) {
  if (status === 'active' || status === 'approved' || status === 'up') return 'default';
  if (status === 'pending' || status === 'degraded') return 'secondary';
  return 'outline';
}

function PageMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl items-center px-4 py-12">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="mt-2 space-y-4">
          <p>{description}</p>
          {action}
        </AlertDescription>
      </Alert>
    </div>
  );
}

function ServiceCard({
  label,
  value,
}: {
  label: string;
  value: string | boolean | undefined;
}) {
  const text = value === undefined ? 'unknown' : String(value);
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        {text === 'up' || text === 'true' ? (
          <CheckCircle2 className="h-4 w-4 text-green-600" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-600" />
        )}
        <span className="font-medium">{text}</span>
      </div>
    </div>
  );
}

export function AdminPage3() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const activeTab = (searchParams.get('tab') as AdminTab) || 'overview';
  const requestStatus = (searchParams.get('status') as RequestStatusFilter) || 'pending';
  const requestPage = Math.max(1, Number(searchParams.get('page') || 1));
  const requestSize = Math.min(100, Math.max(1, Number(searchParams.get('size') || 20)));

  const [reviewDialog, setReviewDialog] = useState<ReviewDialogState | null>(null);
  const [reviewRole, setReviewRole] = useState<UserRole>('user');
  const [rejectReason, setRejectReason] = useState('');
  const [userDialog, setUserDialog] = useState<UserUpdateDialogState | null>(null);

  const accountQueryParams = useMemo(
    () => ({
      status: requestStatus === 'all' ? undefined : requestStatus,
      page: requestPage,
      size: requestSize,
    }),
    [requestStatus, requestPage, requestSize],
  );

  const replaceQuery = (updates: Record<string, string | number | null | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const meQuery = useQuery({
    queryKey: buildAdminQueryKeys.authMe(),
    queryFn: getCurrentAccount,
  });

  const canUseAdmin =
    meQuery.data?.role === 'admin' && meQuery.data?.status === 'active';

  const healthQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemHealth(),
    queryFn: getSystemHealth,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

  const readyQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemReady(),
    queryFn: getSystemReady,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

  const accountRequestsQuery = useQuery({
    queryKey: buildAdminQueryKeys.accountRequests(accountQueryParams),
    queryFn: () => listAdminAccountRequests(accountQueryParams),
    enabled: canUseAdmin,
  });

  const usersQuery = useQuery({
    queryKey: buildAdminQueryKeys.users(),
    queryFn: listAdminUsers,
    enabled: canUseAdmin,
  });

  const reviewMutation = useMutation({
    mutationFn: async (state: ReviewDialogState) => reviewAccountRequest(state.request.requestId, {
      action: state.action,
      role: state.action === 'approve' ? reviewRole : undefined,
      reason: state.action === 'reject' ? rejectReason || undefined : undefined,
    }),
    onSuccess: async () => {
      toast({ title: 'Account request updated' });
      setReviewDialog(null);
      setRejectReason('');
      setReviewRole('user');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
      ]);
    },
    onError: async (error) => {
      const isAlreadyReviewedRequest = isApiError(error) && error.status === 409;
      toast({
        title: isAlreadyReviewedRequest
          ? 'Account request already reviewed'
          : 'Account request update failed',
        description: isAlreadyReviewedRequest
          ? '이미 처리된 계정 요청입니다. 최신 목록을 다시 불러옵니다.'
          : formatError(error),
        variant: 'destructive',
      });
      if (isAlreadyReviewedRequest) {
        await queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] });
      }
    },
  });

  const userMutation = useMutation({
    mutationFn: (state: UserUpdateDialogState) => updateAdminUser(state.user.userId, {
      role: state.role,
      status: state.status,
    }),
    onSuccess: async () => {
      toast({ title: 'User updated' });
      setUserDialog(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.authMe() }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'User update failed',
        description: formatError(error),
        variant: 'destructive',
      });
    },
  });

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (meQuery.isError) {
    return (
      <PageMessage
        title="PFM admin authentication required"
        description={formatError(meQuery.error)}
        action={<Button onClick={() => router.push('/pfm_chat/login')}>Go to PFM login</Button>}
      />
    );
  }

  if (!canUseAdmin) {
    return (
      <PageMessage
        title="Admin permission required"
        description="This console requires an active PFM account with admin role."
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">PFM Admin Console</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {meQuery.data.name} ({meQuery.data.loginId}) · {meQuery.data.organization || 'No organization'}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            healthQuery.refetch();
            readyQuery.refetch();
            accountRequestsQuery.refetch();
            usersQuery.refetch();
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => replaceQuery({ tab: value, page: 1 })}
        className="space-y-4"
      >
        <TabsList className="grid w-full max-w-xl grid-cols-3">
          <TabsTrigger value="overview">System</TabsTrigger>
          <TabsTrigger value="account-requests">Requests</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Health</CardTitle>
                <CardDescription>API, AI, Lab, and storage service status.</CardDescription>
              </CardHeader>
              <CardContent>
                {healthQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Health check failed</AlertTitle>
                    <AlertDescription>{formatError(healthQuery.error)}</AlertDescription>
                  </Alert>
                )}
                <div className="mb-4 flex items-center justify-between">
                  <Badge variant={statusBadgeVariant(healthQuery.data?.status || 'unknown')}>
                    {healthQuery.data?.status || (healthQuery.isLoading ? 'loading' : 'unknown')}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(healthQuery.data?.timestamp)}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ServiceCard label="API" value={healthQuery.data?.services.api} />
                  <ServiceCard label="AI" value={healthQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={healthQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={healthQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Readiness</CardTitle>
                <CardDescription>Whether PFM dependencies are ready for workloads.</CardDescription>
              </CardHeader>
              <CardContent>
                {readyQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Readiness check failed</AlertTitle>
                    <AlertDescription>{formatError(readyQuery.error)}</AlertDescription>
                  </Alert>
                )}
                <div className="mb-4">
                  <Badge variant={readyQuery.data?.ready ? 'default' : 'secondary'}>
                    {readyQuery.data?.ready ? 'ready' : readyQuery.isLoading ? 'loading' : 'not ready'}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <ServiceCard label="AI" value={readyQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={readyQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={readyQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="account-requests">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle>Account Requests</CardTitle>
                  <CardDescription>Review pending PFM account approvals.</CardDescription>
                </div>
                <div className="w-full md:w-48">
                  <Select
                    value={requestStatus}
                    onValueChange={(value) => replaceQuery({ status: value, page: 1 })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {accountRequestsQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Request list failed</AlertTitle>
                  <AlertDescription>{formatError(accountRequestsQuery.error)}</AlertDescription>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountRequestsQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Loading requests...
                      </TableCell>
                    </TableRow>
                  ) : accountRequestsQuery.data?.items.length ? (
                    accountRequestsQuery.data.items.map((request) => (
                      <TableRow key={request.requestId}>
                        <TableCell className="font-medium">{request.name}</TableCell>
                        <TableCell className="font-mono text-xs">{request.userId}</TableCell>
                        <TableCell>{request.organization || '-'}</TableCell>
                        <TableCell className="max-w-[260px] truncate">{request.purpose}</TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(request.status)}>{request.status}</Badge>
                        </TableCell>
                        <TableCell>{formatDate(request.requestedAt)}</TableCell>
                        <TableCell className="text-right">
                          {request.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReviewRole('user');
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'approve' });
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'reject' });
                                }}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Reviewed</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No account requests.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Page {accountRequestsQuery.data?.page || requestPage} · Total{' '}
                  {accountRequestsQuery.data?.total ?? '-'}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={requestPage <= 1 || accountRequestsQuery.isFetching}
                    onClick={() => replaceQuery({ page: requestPage - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      accountRequestsQuery.isFetching
                      || !accountRequestsQuery.data
                      || requestPage * requestSize >= accountRequestsQuery.data.total
                    }
                    onClick={() => replaceQuery({ page: requestPage + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCog className="h-5 w-5" />
                Users
              </CardTitle>
              <CardDescription>Manage PFM account role and active status.</CardDescription>
            </CardHeader>
            <CardContent>
              {usersQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>User list failed</AlertTitle>
                  <AlertDescription>{formatError(usersQuery.error)}</AlertDescription>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Loading users...
                      </TableCell>
                    </TableRow>
                  ) : usersQuery.data?.items.length ? (
                    usersQuery.data.items.map((user) => (
                      <TableRow key={user.userId}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell className="font-mono text-xs">{user.loginId}</TableCell>
                        <TableCell>{user.organization || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(user.status)}>{user.status}</Badge>
                        </TableCell>
                        <TableCell>{formatDate(user.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setUserDialog({
                              user,
                              role: user.role,
                              status: user.status,
                            })}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No users.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!reviewDialog} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.action === 'approve' ? 'Approve account request' : 'Reject account request'}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog?.request.name} ({reviewDialog?.request.userId})
            </DialogDescription>
          </DialogHeader>
          {reviewDialog?.action === 'approve' ? (
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={reviewRole} onValueChange={(value) => setReviewRole(value as UserRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">user</SelectItem>
                  <SelectItem value="admin">admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Reason</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Optional rejection reason"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={reviewDialog?.action === 'reject' ? 'destructive' : 'default'}
              disabled={!reviewDialog || reviewMutation.isPending}
              onClick={() => reviewDialog && reviewMutation.mutate(reviewDialog)}
            >
              {reviewMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!userDialog} onOpenChange={(open) => !open && setUserDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update user account</AlertDialogTitle>
            <AlertDialogDescription>
              Change role or status for {userDialog?.user.name}. This takes effect for future protected API calls.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {userDialog && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={userDialog.role}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    role: value as UserRole,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">user</SelectItem>
                    <SelectItem value="admin">admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={userDialog.status}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    status: value as UserStatus,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="inactive">inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!userDialog || userMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (userDialog) userMutation.mutate(userDialog);
              }}
            >
              {userMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
