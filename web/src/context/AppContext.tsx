"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  api,
  clearAuthToken,
  getAuthToken,
  WS_BASE_URL,
} from "@/lib/api";
import { playKitchenChime } from "@/lib/formatters";
import {
  ROLE_META,
  type HealthStatus,
  type Ingredient,
  type KdsStatus,
  type KdsTicket,
  type Recipe,
  type UserRole,
} from "@/types";

export interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "info" | "warning" | "danger";
}

interface AppContextValue {
  role: UserRole;
  isAuthenticated: boolean;
  authVerified: boolean;
  setRole: (role: UserRole) => void;
  loginAsRole: (role: UserRole) => void;
  authenticateRole: (role: UserRole, pin: string) => Promise<boolean>;
  logout: () => void;

  health: HealthStatus | null;
  wsStatus: "connected" | "connecting" | "offline";
  stockSyncVersion: number;
  ingredients: Ingredient[];
  recipes: Recipe[];
  tickets: KdsTicket[];
  isLoadingData: boolean;
  refreshCatalog: () => Promise<void>;
  updateTicketStatus: (
    ticketId: string,
    status: KdsStatus,
    orderNumber?: string
  ) => Promise<void>;

  toasts: ToastItem[];
  showToast: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;

  isGlossaryOpen: boolean;
  setGlossaryOpen: (open: boolean) => void;

  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>("manager");
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authVerified, setAuthVerified] = useState<boolean>(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [wsStatus, setWsStatus] = useState<
    "connected" | "connecting" | "offline"
  >("connecting");
  const [stockSyncVersion, setStockSyncVersion] = useState<number>(0);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [tickets, setTickets] = useState<KdsTicket[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isGlossaryOpen, setGlossaryOpen] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const soundEnabledRef = useRef<boolean>(true);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    soundEnabledRef.current = enabled;
    setSoundEnabledState(enabled);
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const authenticateRole = useCallback(
    async (targetRole: UserRole, pin: string): Promise<boolean> => {
      try {
        const res = await api.login(targetRole, pin);
        setRoleState(res.user.role);
        setIsAuthenticated(true);
        setAuthVerified(true);
        try {
          localStorage.setItem("menueng_role", res.user.role);
          localStorage.setItem("menueng_auth", "1");
        } catch {
          // ignore storage errors
        }
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  // Restore role & verify/bootstrap JWT token on startup
  useEffect(() => {
    let active = true;
    const bootstrapAuth = async () => {
      let initialRole: UserRole = "manager";
      try {
        const savedRole = localStorage.getItem(
          "menueng_role"
        ) as UserRole | null;
        const savedAuth = localStorage.getItem("menueng_auth");
        if (savedRole && ["manager", "cashier", "kitchen"].includes(savedRole)) {
          initialRole = savedRole;
          if (active) setRoleState(savedRole);
        }
        if (savedAuth === "1" && active) {
          setIsAuthenticated(true);
        }
      } catch {
        // ignore storage errors
      }

      const existingToken = getAuthToken();
      if (existingToken) {
        try {
          const user = await api.getMe();
          if (active) {
            setRoleState(user.role);
            setAuthVerified(true);
          }
          return;
        } catch {
          clearAuthToken();
        }
      }

      // Bootstrap signed demo JWT matching the active role so live demos work seamlessly
      try {
        await api.login(initialRole, ROLE_META[initialRole].pinCode);
        if (active) setAuthVerified(true);
      } catch {
        if (active) setAuthVerified(false);
      }
    };

    void bootstrapAuth();
    return () => {
      active = false;
    };
  }, []);

  const setRole = useCallback(
    (newRole: UserRole) => {
      setRoleState(newRole);
      try {
        localStorage.setItem("menueng_role", newRole);
      } catch {
        // ignore storage errors
      }
      void authenticateRole(newRole, ROLE_META[newRole].pinCode);
    },
    [authenticateRole]
  );

  const loginAsRole = useCallback(
    (newRole: UserRole) => {
      setRoleState(newRole);
      setIsAuthenticated(true);
      try {
        localStorage.setItem("menueng_role", newRole);
        localStorage.setItem("menueng_auth", "1");
      } catch {
        // ignore storage errors
      }
      void authenticateRole(newRole, ROLE_META[newRole].pinCode);
    },
    [authenticateRole]
  );

  const logout = useCallback(() => {
    setIsAuthenticated(false);
    setAuthVerified(false);
    clearAuthToken();
    try {
      localStorage.removeItem("menueng_auth");
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const [h, ings, recs, kds] = await Promise.all([
        api.getHealth().catch(() => null),
        api.getIngredients().catch(() => null),
        api.getRecipes().catch(() => null),
        api.getKdsTickets().catch(() => null),
      ]);
      if (h) setHealth(h);
      if (ings !== null) setIngredients(ings);
      if (recs !== null) setRecipes(recs);
      if (kds !== null) setTickets(kds);
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
    const healthInterval = setInterval(() => {
      api.getHealth().then(setHealth).catch(() => setHealth(null));
    }, 15000);
    return () => clearInterval(healthInterval);
  }, [refreshCatalog]);

  // Real-Time WebSocket Hub connection (KDS + Live Stock Sync + Order Void)
  useEffect(() => {
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      setWsStatus("connecting");

      try {
        const ws = new WebSocket(WS_BASE_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!isMounted) return;
          setWsStatus("connected");
        };

        ws.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.event === "INITIAL_STATE" && Array.isArray(msg.data)) {
              setTickets(msg.data as KdsTicket[]);
            } else if (msg.event === "NEW_ORDER" && msg.data) {
              const incoming = msg.data as KdsTicket;
              setTickets((prev) => {
                if (
                  prev.some(
                    (t) =>
                      t.id === incoming.id ||
                      t.orderNumber === incoming.orderNumber
                  )
                ) {
                  return prev;
                }
                if (soundEnabledRef.current) {
                  playKitchenChime();
                }
                return [incoming, ...prev];
              });
              api.getIngredients().then(setIngredients).catch(() => {});
              api.getRecipes().then(setRecipes).catch(() => {});
              setStockSyncVersion((v) => v + 1);
            } else if (msg.event === "ORDER_STATUS_CHANGED" && msg.data) {
              const { id, orderNumber, status } = msg.data as {
                id?: string;
                orderNumber?: string;
                status: KdsStatus;
              };
              setTickets((prev) =>
                prev.map((t) =>
                  t.id === id ||
                  t.orderNumber === orderNumber ||
                  t.orderNumber === id
                    ? { ...t, status }
                    : t
                )
              );
              if (status === "READY" && soundEnabledRef.current) {
                playKitchenChime();
              }
            } else if (msg.event === "ORDER_VOIDED" && msg.data) {
              const { id, orderId, orderNumber } = msg.data as {
                id?: string;
                orderId?: string;
                orderNumber?: string;
              };
              setTickets((prev) =>
                prev.filter(
                  (t) =>
                    t.id !== id &&
                    t.orderId !== orderId &&
                    t.orderNumber !== orderNumber
                )
              );
              api.getIngredients().then(setIngredients).catch(() => {});
              api.getRecipes().then(setRecipes).catch(() => {});
              setStockSyncVersion((v) => v + 1);
            } else if (msg.event === "STOCK_UPDATED") {
              api.getIngredients().then(setIngredients).catch(() => {});
              api.getRecipes().then(setRecipes).catch(() => {});
              setStockSyncVersion((v) => v + 1);
            }
          } catch {
            // ignore non-JSON messages
          }
        };

        ws.onclose = () => {
          if (!isMounted) return;
          setWsStatus("offline");
          reconnectTimerRef.current = setTimeout(connect, 3000);
        };

        ws.onerror = () => {
          if (!isMounted) return;
          setWsStatus("offline");
          ws.close();
        };
      } catch {
        setWsStatus("offline");
        reconnectTimerRef.current = setTimeout(connect, 3000);
      }
    };

    connect();

    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ event: "PING" }));
      }
    }, 20000);

    return () => {
      isMounted = false;
      clearInterval(pingInterval);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, []);

  const updateTicketStatus = useCallback(
    async (ticketId: string, status: KdsStatus, orderNumber?: string) => {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId || (orderNumber && t.orderNumber === orderNumber)
            ? { ...t, status }
            : t
        )
      );
      try {
        await api.updateKdsStatus(ticketId, status, orderNumber);
      } catch {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              event: "ORDER_STATUS_CHANGED",
              token: getAuthToken(),
              data: { id: ticketId, orderNumber, status },
            })
          );
        }
      }
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        role,
        isAuthenticated,
        authVerified,
        setRole,
        loginAsRole,
        authenticateRole,
        logout,
        health,
        wsStatus,
        stockSyncVersion,
        ingredients,
        recipes,
        tickets,
        isLoadingData,
        refreshCatalog,
        updateTicketStatus,
        toasts,
        showToast,
        dismissToast,
        isGlossaryOpen,
        setGlossaryOpen,
        soundEnabled,
        setSoundEnabled,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
