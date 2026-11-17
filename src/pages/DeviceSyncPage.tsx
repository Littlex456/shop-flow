import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { useShop } from '@/src/contexts/ShopContext';
import { formatDateTime } from '@/src/lib/utils';
import { removeDeviceRecord, setDeviceStatus } from '@/src/services/shopService';

export const DeviceSyncPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    devices,
    isOnline,
    isSyncing,
    lastSyncAt,
    pendingQueue,
    syncConflicts,
    syncNow,
    resolveConflict,
  } = useShop();

  const openConflicts = syncConflicts.filter((c) => !c.resolved);

  const handleToggleRevoke = async (targetId: string, currentStatus: 'active' | 'revoked') => {
    if (!user) return;
    if (targetId === deviceId && currentStatus === 'active') {
      toast.error('You cannot revoke the device you are currently using.');
      return;
    }
    const nextStatus = currentStatus === 'active' ? 'revoked' : 'active';
    try {
      await setDeviceStatus(user.uid, targetId, nextStatus);
      toast.success(
        nextStatus === 'revoked' ? 'Device access revoked.' : 'Device access restored.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update device status');
    }
  };

  const handleRemoveDevice = async (targetId: string) => {
    if (!user) return;
    if (targetId === deviceId) {
      toast.error('Cannot delete the active terminal record while in use.');
      return;
    }
    try {
      await removeDeviceRecord(user.uid, targetId);
      toast.success('Device removed from registered terminals.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove device');
    }
  };

  return (
    <div className="space-y-6">
      {/* Connectivity & Sync Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Connection Status</p>
            <div className="mt-1.5 flex items-center gap-2">
              {isOnline ? (
                <>
                  <Wifi className="h-5 w-5 text-emerald-600" />
                  <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    Online
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="h-5 w-5 text-amber-600" />
                  <span className="text-lg font-bold text-amber-700 dark:text-amber-400">
                    Offline Mode
                  </span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 truncate">
              {deviceName}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Last Synchronization</p>
            <p className="mt-1.5 text-sm font-semibold">
              {lastSyncAt ? formatDateTime(lastSyncAt) : 'Not yet synced'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 font-mono truncate">
              ID: {deviceId}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Pending Offline Queue</p>
            <p className="mt-1.5 text-2xl font-bold font-mono">{pendingQueue.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              {pendingQueue.length === 0
                ? 'All local changes synced'
                : 'Queued in IndexedDB'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Sync Conflicts</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {openConflicts.length}
              </p>
            </div>
            <Button
              size="sm"
              className="mt-2 w-full"
              disabled={!isOnline || isSyncing}
              onClick={() => void syncNow()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Synchronizing...' : 'Sync Now'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Offline Stock Reconciliation Notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 flex items-start gap-3">
        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
        <p>
          <strong>Multi-Device Offline Reconciliation:</strong> Disconnected devices cannot share live shelf stock counts in real time. Each transaction uses a unique client identifier for idempotent synchronization without duplicates. If two devices sell the same remaining stock while offline, ShopFlow flags a stock reconciliation alert below rather than silently overwriting newer inventory.
        </p>
      </div>

      {/* Explicit Synchronization Conflicts */}
      {openConflicts.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <CardTitle className="text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Synchronization Conflicts Requiring Reconciliation ({openConflicts.length})
            </CardTitle>
            <CardDescription>
              Review and verify physical stock counts for items flagged during offline sync.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {openConflicts.map((c) => (
              <div
                key={c.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900 dark:bg-amber-950/40"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    {c.message}
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-300">{c.details}</p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    {formatDateTime(c.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void resolveConflict(c.id)}
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Mark Resolved
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Pending Offline Queue Details */}
      {pendingQueue.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending Synchronization Queue ({pendingQueue.length})</CardTitle>
            <CardDescription>
              Stored safely in IndexedDB and transmitted automatically once online.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operation</TableHead>
                  <TableHead>Client TX ID</TableHead>
                  <TableHead>Queued At</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingQueue.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="font-medium text-xs">{q.type}</TableCell>
                    <TableCell className="font-mono text-xs">{q.clientTransactionId}</TableCell>
                    <TableCell className="text-xs">{formatDateTime(q.createdAt)}</TableCell>
                    <TableCell>
                      <Badge variant={q.lastError ? 'destructive' : 'warning'}>
                        {q.lastError ? 'Retry Pending' : 'Queued'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Registered Devices */}
      <Card>
        <CardHeader>
          <CardTitle>Registered Devices ({devices.length})</CardTitle>
          <CardDescription>
            Terminals and mobile devices connected to your ShopFlow owner account. Revoke access immediately if a device is lost or replaced.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {devices.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-zinc-400">
              No devices registered yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Last Synced</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Access Control</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.map((dev) => {
                  const isCurrent = dev.id === deviceId;
                  return (
                    <TableRow key={dev.id}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Laptop className="h-4 w-4 text-slate-400 shrink-0" />
                          <div>
                            <p className="font-medium">
                              {dev.deviceName}{' '}
                              {isCurrent && (
                                <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                                  (This Device)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">{dev.id}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-zinc-400">
                        {dev.platform}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateTime(dev.lastSyncAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={dev.status === 'active' ? 'success' : 'destructive'}>
                          {dev.status === 'active' ? 'Authorized' : 'Revoked'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {!isCurrent && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant={dev.status === 'active' ? 'outline' : 'default'}
                              onClick={() => void handleToggleRevoke(dev.id, dev.status)}
                            >
                              {dev.status === 'active' ? (
                                <>
                                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                  Revoke
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Restore
                                </>
                              )}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-rose-600"
                              onClick={() => void handleRemoveDevice(dev.id)}
                              title="Remove device"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
