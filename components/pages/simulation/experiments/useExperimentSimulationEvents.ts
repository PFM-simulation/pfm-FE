'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { buildAdminQueryKeys } from '@/lib/api/admin';
import { subscribeSimulationEvents } from '@/lib/api/resourceEvents';
import { projectSimulationEventToQueryCache } from '@/lib/simulationEventQueryCache';
import type { WebSocketSubscription } from '@/lib/api/websocket';

const EXPERIMENT_SIMULATION_EVENT_INTERVAL_SECONDS = 5;

interface UseExperimentSimulationEventsOptions {
  enabled: boolean;
  simulationIds: readonly string[];
}

interface UseExperimentSimulationEventsResult {
  errorsBySimulationId: Readonly<Record<string, string>>;
  restartSubscriptions: () => void;
}

function getConnectionErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Simulation WebSocket connection failed.';
}

/** Owns the current Experiment page's active Simulation event subscriptions. */
export function useExperimentSimulationEvents({
  enabled,
  simulationIds,
}: UseExperimentSimulationEventsOptions): UseExperimentSimulationEventsResult {
  const queryClient = useQueryClient();
  const subscriptionsRef = useRef(new Map<string, WebSocketSubscription>());
  const [errorsBySimulationId, setErrorsBySimulationId] = useState<Record<string, string>>({});
  const [subscriptionGeneration, setSubscriptionGeneration] = useState(0);

  const closeSubscriptions = useCallback(() => {
    subscriptionsRef.current.forEach(subscription => subscription.cleanup());
    subscriptionsRef.current.clear();
  }, []);
  const restartSubscriptions = useCallback(() => {
    closeSubscriptions();
    setErrorsBySimulationId({});
    setSubscriptionGeneration(current => current + 1);
  }, [closeSubscriptions]);

  useEffect(() => {
    const desiredSimulationIds = new Set(enabled ? simulationIds : []);
    const subscriptions = subscriptionsRef.current;

    subscriptions.forEach((subscription, simulationId) => {
      if (desiredSimulationIds.has(simulationId)) return;
      subscription.cleanup();
      subscriptions.delete(simulationId);
    });

    setErrorsBySimulationId(current => {
      const entries = Object.entries(current).filter(([simulationId]) => (
        desiredSimulationIds.has(simulationId)
      ));
      if (entries.length === Object.keys(current).length) return current;
      return Object.fromEntries(entries);
    });

    desiredSimulationIds.forEach(simulationId => {
      if (subscriptions.has(simulationId)) return;

      let subscription: WebSocketSubscription | null = null;
      let latestSimulationSummaryIdentity: string | null = null;
      const isCurrentSubscription = () => (
        subscription !== null
        && subscriptionsRef.current.get(simulationId) === subscription
      );
      const clearConnectionError = () => {
        setErrorsBySimulationId(current => {
          if (!(simulationId in current)) return current;
          const next = { ...current };
          delete next[simulationId];
          return next;
        });
      };
      const setConnectionError = (message: string) => {
        setErrorsBySimulationId(current => ({
          ...current,
          [simulationId]: message,
        }));
      };

      try {
        subscription = subscribeSimulationEvents(simulationId, {
          pollIntervalSeconds: EXPERIMENT_SIMULATION_EVENT_INTERVAL_SECONDS,
          onConnectionStateChange: snapshot => {
            if (isCurrentSubscription() && snapshot.state === 'open') {
              clearConnectionError();
            }
          },
          onEvent: event => {
            if (!isCurrentSubscription() || event.type === 'heartbeat') return;
            if (event.type === 'error') {
              setConnectionError(event.data.message);
              return;
            }

            clearConnectionError();
            const projection = projectSimulationEventToQueryCache(
              queryClient,
              simulationId,
              event.data,
            );
            const nextSimulationSummaryIdentity = JSON.stringify([
              event.data.simulation.title,
              event.data.simulation.status,
            ]);
            const shouldInvalidateSimulationLists = latestSimulationSummaryIdentity === null
              ? projection.shouldInvalidateSimulationLists
              : latestSimulationSummaryIdentity !== nextSimulationSummaryIdentity;
            latestSimulationSummaryIdentity = nextSimulationSummaryIdentity;
            if (shouldInvalidateSimulationLists) {
              void queryClient.invalidateQueries({
                queryKey: buildAdminQueryKeys.simulationsListRoot(),
              });
            }
          },
          onError: error => {
            if (isCurrentSubscription() && !error.retryable) {
              setConnectionError(error.message);
            }
          },
        });
        subscriptions.set(simulationId, subscription);
      } catch (error) {
        setConnectionError(getConnectionErrorMessage(error));
      }
    });
  }, [enabled, queryClient, simulationIds, subscriptionGeneration]);

  useEffect(() => closeSubscriptions, [closeSubscriptions]);

  return {
    errorsBySimulationId,
    restartSubscriptions,
  };
}
