'use client';

import { AlertCircle, Check, X } from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatDate } from '@/components/pages/admin/adminFormatters';
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type { RequestStatusFilter } from '@/components/pages/admin/adminUrlState';
import type {
  AdminAccountRequest,
  PaginatedResponse,
} from '@/lib/api/admin';

type ReviewAction = 'approve' | 'reject';

interface AccountRequestListState {
  data?: PaginatedResponse<AdminAccountRequest>;
  error: unknown;
  isError: boolean;
  isLoading: boolean;
  isFetching: boolean;
}

interface AdminAccountRequestsPanelProps {
  accountRequests: AccountRequestListState;
  requestStatus: RequestStatusFilter;
  requestPage: number;
  requestSize: number;
  onPageChange: (page: number) => void;
  onReview: (request: AdminAccountRequest, action: ReviewAction) => void;
  onStatusChange: (status: RequestStatusFilter) => void;
}

const ACCOUNT_STATUS_OPTIONS: Array<{ label: string; value: RequestStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
];

export function AdminAccountRequestsPanel({
  accountRequests,
  requestStatus,
  requestPage,
  requestSize,
  onPageChange,
  onReview,
  onStatusChange,
}: AdminAccountRequestsPanelProps) {
  return (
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
              onValueChange={(value) => onStatusChange(value as RequestStatusFilter)}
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
        {accountRequests.isError && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Request list failed</AlertTitle>
            <AdminErrorDescription error={accountRequests.error} />
          </Alert>
        )}
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Login ID</TableHead>
                <TableHead>Request ID</TableHead>
                <TableHead>Organization</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accountRequests.isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    Loading requests...
                  </TableCell>
                </TableRow>
              ) : accountRequests.data?.items.length ? (
                accountRequests.data.items.map((request) => (
                  <TableRow key={request.requestId}>
                    <TableCell className="font-medium">{request.name}</TableCell>
                    <TableCell className="font-mono text-xs">{request.userId}</TableCell>
                    <TableCell>
                      <CopyableText value={request.requestId} buttonLabel="Copy request ID" />
                    </TableCell>
                    <TableCell>{request.organization || '-'}</TableCell>
                    <TableCell className="max-w-[260px] truncate">{request.purpose}</TableCell>
                    <TableCell>
                      <StatusBadge status={request.status} />
                    </TableCell>
                    <TableCell>{formatDate(request.requestedAt)}</TableCell>
                    <TableCell className="text-right">
                      {request.status === 'pending' ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onReview(request, 'approve')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => onReview(request, 'reject')}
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
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    No account requests.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="md:hidden">
          {accountRequests.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading requests...</p>
          ) : accountRequests.data?.items.length ? (
            accountRequests.data.items.map((request) => (
              <AdminMobileListItem
                key={request.requestId}
                itemValue={request.requestId}
                triggerLabel={`Show details for ${request.name}`}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-medium">{request.name}</p>
                    <StatusBadge status={request.status} />
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Login ID</dt>
                      <dd className="mt-1 break-all font-mono text-xs">{request.userId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Request ID</dt>
                      <dd className="mt-1"><CopyableText value={request.requestId} buttonLabel="Copy request ID" /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Organization</dt>
                      <dd className="mt-1 break-words">{request.organization || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Purpose</dt>
                      <dd className="mt-1 break-words">{request.purpose || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Requested</dt>
                      <dd className="mt-1">{formatDate(request.requestedAt)}</dd>
                    </div>
                  </dl>
                )}
              >
                {request.status === 'pending' ? (
                  <div className="flex justify-end gap-2 border-t pt-3">
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-9 w-9"
                      aria-label={`Approve ${request.name}`}
                      title="Approve"
                      onClick={() => onReview(request, 'approve')}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="destructive"
                      className="h-9 w-9"
                      aria-label={`Reject ${request.name}`}
                      title="Reject"
                      onClick={() => onReview(request, 'reject')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <p className="border-t pt-3 text-xs text-muted-foreground">Reviewed</p>
                )}
              </AdminMobileListItem>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No account requests.</p>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Page {accountRequests.data?.page || requestPage} - Total{' '}
            {accountRequests.data?.total ?? '-'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={requestPage <= 1 || accountRequests.isFetching}
              onClick={() => onPageChange(requestPage - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                accountRequests.isFetching
                || !accountRequests.data
                || requestPage * requestSize >= accountRequests.data.total
              }
              onClick={() => onPageChange(requestPage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
