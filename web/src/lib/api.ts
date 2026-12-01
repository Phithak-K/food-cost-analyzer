import type {
  ForecastSummary,
  HealthStatus,
  Ingredient,
  InsufficientIngredientDetail,
  KdsStatus,
  KdsTicket,
  MenuMatrixAnalytics,
  OrderRecord,
  Recipe,
  SimulationResult,
  StockMovement,
  StockMovementSummary,
  StockMovementType,
} from "@/types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  API_BASE_URL.replace(/^http/, "ws") + "/ws";

export class InsufficientStockApiError extends Error {
  public readonly insufficientItems: InsufficientIngredientDetail[];

  constructor(message: string, items: InsufficientIngredientDetail[]) {
    super(message);
    this.name = "InsufficientStockApiError";
    this.insufficientItems = items;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (body?.code === "INSUFFICIENT_STOCK" && Array.isArray(body?.insufficientItems)) {
      throw new InsufficientStockApiError(
        body.error || "วัตถุดิบไม่เพียงพอสำหรับการตัดสต็อก",
        body.insufficientItems
      );
    }
    throw new Error(body?.detail || body?.error || `HTTP ${res.status}`);
  }
  return body as T;
}

export const api = {
  getHealth: () => request<HealthStatus>("/api/health"),

  // Ingredients
  getIngredients: async (): Promise<Ingredient[]> => {
    const res = await request<{ data: Ingredient[] }>("/api/ingredients");
    return res.data;
  },
  createIngredient: async (payload: {
    name: string;
    category: string;
    purchasePrice: number;
    purchaseQuantity: number;
    purchaseUnit: string;
    yieldPercent: number;
    currentStock: number;
    minStockAlert: number;
    supplier: string;
  }): Promise<Ingredient> => {
    const res = await request<{ data: Ingredient }>("/api/ingredients", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  updateIngredient: async (
    id: string,
    payload: Partial<Ingredient>
  ): Promise<Ingredient> => {
    const res = await request<{ data: Ingredient }>(`/api/ingredients/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  restockIngredient: async (
    id: string,
    amount: number,
    options?: { note?: string; referenceCode?: string; actorRole?: string }
  ): Promise<Ingredient> => {
    const res = await request<{ data: Ingredient; movement?: StockMovement }>(
      `/api/ingredients/${id}/restock`,
      {
        method: "PATCH",
        body: JSON.stringify({
          amount,
          ...(options?.note?.trim() ? { note: options.note.trim() } : {}),
          ...(options?.referenceCode?.trim()
            ? { referenceCode: options.referenceCode.trim() }
            : {}),
          ...(options?.actorRole?.trim()
            ? { actorRole: options.actorRole.trim() }
            : {}),
        }),
      }
    );
    return res.data;
  },
  recordWaste: async (
    id: string,
    amount: number,
    options?: { note?: string; referenceCode?: string; actorRole?: string }
  ): Promise<{ data: Ingredient; movement: StockMovement }> => {
    return request<{ data: Ingredient; movement: StockMovement }>(
      `/api/ingredients/${id}/waste`,
      {
        method: "POST",
        body: JSON.stringify({
          amount,
          ...(options?.note?.trim() ? { note: options.note.trim() } : {}),
          ...(options?.referenceCode?.trim()
            ? { referenceCode: options.referenceCode.trim() }
            : {}),
          ...(options?.actorRole?.trim()
            ? { actorRole: options.actorRole.trim() }
            : {}),
        }),
      }
    );
  },
  getStockMovements: async (params?: {
    movementType?: StockMovementType | "ALL";
    ingredientId?: string;
    search?: string;
    limit?: number;
  }): Promise<{
    count: number;
    summary: StockMovementSummary;
    data: StockMovement[];
  }> => {
    const qs = new URLSearchParams();
    if (params?.movementType && params.movementType !== "ALL") {
      qs.set("movement_type", params.movementType);
    }
    if (params?.ingredientId) {
      qs.set("ingredient_id", params.ingredientId);
    }
    if (params?.search?.trim()) {
      qs.set("search", params.search.trim());
    }
    if (params?.limit) {
      qs.set("limit", String(params.limit));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/ingredients/movements${suffix}`);
  },
  deleteIngredient: (id: string) =>
    request<{ success: boolean }>(`/api/ingredients/${id}`, {
      method: "DELETE",
    }),

  // Recipes
  getRecipes: async (): Promise<Recipe[]> => {
    const res = await request<{ data: Recipe[] }>("/api/recipes");
    return res.data;
  },
  getRecipe: async (id: string): Promise<Recipe> => {
    const res = await request<{ data: Recipe }>(`/api/recipes/${id}`);
    return res.data;
  },
  createRecipe: async (payload: {
    name: string;
    category: string;
    sellingPrice: number;
    targetCostPercent: number;
    unitsSoldMonthly: number;
    items: Array<{ ingredientId: string; quantityUsed: number; unit: string }>;
  }): Promise<Recipe> => {
    const res = await request<{ data: Recipe }>("/api/recipes", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  updateRecipe: async (
    id: string,
    payload: {
      name: string;
      category: string;
      sellingPrice: number;
      targetCostPercent: number;
      unitsSoldMonthly: number;
      items: Array<{ ingredientId: string; quantityUsed: number; unit: string }>;
    }
  ): Promise<Recipe> => {
    const res = await request<{ data: Recipe }>(`/api/recipes/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  deleteRecipe: (id: string) =>
    request<{ success: boolean }>(`/api/recipes/${id}`, {
      method: "DELETE",
    }),

  // Orders & POS
  getOrders: async (): Promise<{
    data: OrderRecord[];
    summary: {
      totalRevenue: number;
      totalCost: number;
      totalProfit: number;
      averageFoodCostPct: number;
    };
  }> => {
    return request("/api/orders");
  },
  createOrder: async (payload: {
    tableNumber: string;
    orderType: string;
    items: Array<{ recipeId: string; quantity: number; note?: string }>;
  }): Promise<{ data: OrderRecord; kdsTicket: KdsTicket }> => {
    return request("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // Analytics, AI Forecast, Simulation & KDS
  getMenuMatrix: async (): Promise<MenuMatrixAnalytics> => {
    const res = await request<{ data: MenuMatrixAnalytics }>(
      "/api/analytics/menu-matrix"
    );
    return res.data;
  },
  getForecast: async (): Promise<ForecastSummary> => {
    const res = await request<{ data: ForecastSummary }>(
      "/api/analytics/forecast"
    );
    return res.data;
  },
  simulateWhatIf: async (payload: {
    adjustments: Array<{ ingredientId: string; percentChange: number }>;
    targetCostThreshold?: number;
  }): Promise<SimulationResult> => {
    const res = await request<{ data: SimulationResult }>(
      "/api/analytics/simulate",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },
  getKdsTickets: async (): Promise<KdsTicket[]> => {
    const res = await request<{ data: KdsTicket[] }>("/api/analytics/kds-tickets");
    return res.data;
  },
  updateKdsStatus: async (
    ticketId: string,
    status: KdsStatus,
    orderNumber?: string
  ): Promise<KdsTicket> => {
    const res = await request<{ data: KdsTicket }>(
      `/api/analytics/kds-tickets/${encodeURIComponent(ticketId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status, orderNumber }),
      }
    );
    return res.data;
  },
};
