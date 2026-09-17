'use client';

import { AlertCircle, Pencil, UserCog } from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { AdminUser } from '@/lib/api/admin';

interface AdminUsersState {
  data?: { items: AdminUser[] };
  error: unknown;
  isError: boolean;
  isLoading: boolean;
}

interface AdminUsersPanelProps {
  onEditUser: (user: AdminUser) => void;
  users: AdminUsersState;
}

export function AdminUsersPanel({
  onEditUser,
  users,
}: AdminUsersPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCog className="h-5 w-5" />
          Users
        </CardTitle>
        <CardDescription>Manage PFM account role and active status.</CardDescription>
      </CardHeader>
      <CardContent>
        {users.isError && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>User list failed</AlertTitle>
            <AdminErrorDescription error={users.error} />
          </Alert>
        )}
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Login ID</TableHead>
                <TableHead>User ID</TableHead>
                <TableHead>Organization</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    Loading users...
                  </TableCell>
                </TableRow>
              ) : users.data?.items.length ? (
                users.data.items.map((user) => (
                  <TableRow key={user.userId}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell className="font-mono text-xs">{user.loginId}</TableCell>
                    <TableCell>
                      <CopyableText value={user.userId} buttonLabel="Copy user ID" />
                    </TableCell>
                    <TableCell>{user.organization || '-'}</TableCell>
                    <TableCell className="min-w-[280px]">
                      {user.email ? (
                        <span className="flex w-full items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-xs" title={user.email}>{user.email}</span>
                          <Badge
                            className="shrink-0"
                            variant={user.emailVerified ? 'default' : 'secondary'}
                          >
                            {user.emailVerified ? 'verified' : 'unverified'}
                          </Badge>
                        </span>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={user.status} />
                    </TableCell>
                    <TableCell>{formatDate(user.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onEditUser(user)}
                      >
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    No users.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="md:hidden">
          {users.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading users...</p>
          ) : users.data?.items.length ? (
            users.data.items.map((user) => (
              <AdminMobileListItem
                key={user.userId}
                itemValue={user.userId}
                triggerLabel={`Show details for ${user.name}`}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-medium">{user.name}</p>
                    <StatusBadge status={user.status} />
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Login ID</dt>
                      <dd className="mt-1 break-all font-mono text-xs">{user.loginId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">User ID</dt>
                      <dd className="mt-1"><CopyableText value={user.userId} buttonLabel="Copy user ID" /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Organization</dt>
                      <dd className="mt-1 break-words">{user.organization || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Email</dt>
                      <dd className="mt-1 break-all text-xs">{user.email || '-'}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-xs text-muted-foreground">Email verification</dt>
                      <dd>
                        <Badge variant={user.emailVerified ? 'default' : 'secondary'}>
                          {user.emailVerified ? 'verified' : 'unverified'}
                        </Badge>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-xs text-muted-foreground">Role</dt>
                      <dd><Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>{user.role}</Badge></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Created</dt>
                      <dd className="mt-1">{formatDate(user.createdAt)}</dd>
                    </div>
                  </dl>
                )}
              >
                <div className="flex justify-end border-t pt-3">
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-9 w-9"
                    aria-label={`Edit ${user.name}`}
                    title="Edit"
                    onClick={() => onEditUser(user)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
              </AdminMobileListItem>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No users.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
