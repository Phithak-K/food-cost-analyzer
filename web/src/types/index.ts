export type UserRole = "manager" | "cashier" | "kitchen";

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  defaultRoute: string;
  accentHex: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  manager: {
    id: "manager",
    label: "ผู้จัดการ (Manager)",
    shortLabel: "Manager",
    description:
      "เข้าถึงครบทุกระบบ: แดชบอร์ดเมทริกซ์, คลังวัตถุดิบ, สูตรอาหาร, Simulation, AI Forecast, POS, KDS",
    defaultRoute: "/dashboard",
    accentHex: "#10B981",
  },
  cashier: {
    id: "cashier",
    label: "แคชเชียร์ (Cashier)",
    shortLabel: "Cashier",
    description: "หน้าร้านรับออเดอร์ (Quick POS), เช็กสต็อกหน้าร้าน และดูประวัติบิลขาย",
    defaultRoute: "/pos",
    accentHex: "#38BDF8",
  },
  kitchen: {
    id: "kitchen",
    label: "ครัว (Kitchen)",
    shortLabel: "Kitchen",
    description: "จอแสดงคิวอาหารในครัว (KDS) และคู่มือสเปกการตักปรุง (Portion Guide)",
    defaultRoute: "/kds",
    accentHex: "#F59E0B",
  },
};

export function canRoleAccessRoute(role: UserRole, pathname: string): boolean {
  if (pathname.startsWith("/display") || pathname.startsWith("/role-select")) return true;
  if (role === "manager") return true;
  if (role === "cashier") {
    return pathname.startsWith("/pos") || pathname.startsWith("/orders");
  }
  if (role === "kitchen") {
    return pathname.startsWith("/kds");
  }
  return false;
}

export interface Ingredient {
  id: string;
  name: string;
  category: string;
  purchasePrice: number;
  purchaseQuantity: number;
  purchaseUnit: string;
  costPerBaseUnit: number;
  yieldPercent: number;
  currentStock: number;
  minStockAlert: number;
  shelfLifeDays: number;
  supplier: string;
  isLowStock: boolean;
  isCriticalStock: boolean;
}

export type StockMovementType =
  | "RESTOCK"
  | "ORDER_DEDUCT"
  | "ORDER_VOID"
  | "ADJUSTMENT"
  | "WASTE"
  | "INITIAL";

export interface StockMovement {
  id: string;
  ingredientId: string | null;
  ingredientName: string;
  movementType: StockMovementType;
  quantityChange: number;
  unit: string;
  balanceBefore: number;
  balanceAfter: number;
  referenceCode: string;
  actorRole: string;
  note: string;
  createdAt: string;
}

export interface StockMovementSummary {
  totalMovements: number;
  restockCount: number;
  orderDeductCount: number;
  orderVoidCount: number;
  wasteCount: number;
  adjustmentCount: number;
}

export interface AutoPoItem {
  ingredientId: string;
  ingredientName: string;
  category: string;
  unit: string;
  currentStock: number;
  minStockAlert: number;
  suggestedQty: number;
  unitPrice: number;
  estimatedCost: number;
  riskLevel: "CRITICAL" | "WARNING" | "SAFE";
  isCriticalStock: boolean;
}

export interface AutoPurchaseOrder {
  poNumber: string;
  supplier: string;
  itemCount: number;
  estimatedTotalCost: number;
  criticalCount: number;
  items: AutoPoItem[];
}

export interface AutoPoSummary {
  generatedAt: string;
  supplierCount: number;
  totalItems: number;
  grandTotalCost: number;
  purchaseOrders: AutoPurchaseOrder[];
}

export interface AuthUserInfo {
  role: UserRole;
  label: string;
  actorLabel: string;
}

export interface AuthLoginResponse {
  success: boolean;
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUserInfo;
}

export interface VoidOrderRestoredItem {
  ingredientId: string;
  name: string;
  restoredAmount: number;
  unit: string;
  newStock: number;
}

export interface RecipeItemBreakdown {
  ingredientId: string;
  name: string;
  category: string;
  quantityUsed: number;
  unit: string;
  costPerBaseUnit: number;
  yieldPercent: number;
  currentStock: number;
  purchaseUnit: string;
  itemCost: number;
  percentageOfTotalCost: number;
}

export interface Recipe {
  id: string;
  name: string;
  category: string;
  sellingPrice: number;
  targetCostPercent: number;
  unitsSoldMonthly: number;
  totalCost: number;
  foodCostPercentage: number;
  contributionMargin: number;
  suggestedPrice: number;
  isOverTarget: boolean;
  status: "EXCELLENT" | "OPTIMAL" | "CRITICAL";
  maxPortionsAvailable: number;
  canCook: boolean;
  items: RecipeItemBreakdown[];
}

export interface MenuMatrixItem {
  recipeId: string;
  name: string;
  category: string;
  sellingPrice: number;
  totalCost: number;
  contributionMargin: number;
  foodCostPercentage: number;
  unitsSold: number;
  totalRevenue: number;
  totalProfit: number;
  quadrant: "STAR" | "PLOWHORSE" | "PUZZLE" | "DOG";
  quadrantName: string;
  strategy: string;
}

export interface CategoryBreakdown {
  category: string;
  revenue: number;
  cost: number;
  profit: number;
  recipeCount: number;
}

export interface MenuMatrixAnalytics {
  averageUnitsSold: number;
  averageContributionMargin: number;
  popularityBenchmark?: number;
  weightedAverageMargin?: number;
  totalRevenue: number;
  totalFoodCost: number;
  totalGrossProfit: number;
  overallFoodCostPercentage: number;
  quadrantCounts: {
    stars: number;
    plowhorses: number;
    puzzles: number;
    dogs: number;
  };
  recommendations: {
    starStrategy: string;
    plowhorseStrategy: string;
    puzzleStrategy: string;
    dogStrategy: string;
  };
  categoryBreakdown: CategoryBreakdown[];
  items: MenuMatrixItem[];
}

export interface IngredientForecast {
  ingredientId: string;
  ingredientName: string;
  category: string;
  purchaseUnit: string;
  currentStock: number;
  shelfLifeDays: number;
  orderHorizonDays?: number;
  dailyConsumption: number;
  daysRemaining: number;
  riskLevel: "CRITICAL" | "WARNING" | "SAFE";
  potentialWasteQuantity: number;
  potentialWasteValue: number;
  suggestedOrder7Days: number;
  suggestedOrderValue: number;
  projected7DayTrend: number[];
  projected7DayLabels?: string[];
  trendSlopePercent?: number;
  activeHistoryDays?: number;
  message: string;
  actionRecommendation: string;
}

export interface ForecastSummary {
  engine: string;
  totalWasteValueAtRisk: number;
  criticalItemsCount: number;
  warningItemsCount: number;
  safeItemsCount: number;
  suggestedOrderTotalValue: number;
  forecastBasisDays: number;
  totalOrdersAnalyzed: number;
  generatedAt: string;
  items: IngredientForecast[];
}

export interface SimulatedRecipeComparison {
  recipeId: string;
  recipeName: string;
  category: string;
  sellingPrice: number;
  unitsSoldMonthly: number;
  oldCost: number;
  newCost: number;
  costDifference: number;
  costPercentChange: number;
  oldFoodCostPercentage: number;
  newFoodCostPercentage: number;
  foodCostPercentageDifference: number;
  oldContributionMargin: number;
  newContributionMargin: number;
  oldMonthlyProfit: number;
  newMonthlyProfit: number;
  monthlyProfitDifference: number;
  wasOverThreshold: boolean;
  isOverThreshold: boolean;
  becameCritical: boolean;
  usedAdjustedIngredients: string[];
}

export interface SimulationResult {
  summary: {
    totalMonthlyRevenue: number;
    oldMonthlyTotalCost: number;
    newMonthlyTotalCost: number;
    totalCostDifference: number;
    oldMonthlyGrossProfit: number;
    newMonthlyGrossProfit: number;
    netProfitDifference: number;
    oldOverallCostPercentage: number;
    newOverallCostPercentage: number;
    costPercentageDifference: number;
    impactedRecipesCount: number;
    newlyCriticalRecipesCount: number;
    totalCriticalRecipesCount: number;
    adjustedIngredientsSummary: Array<{
      id: string;
      name: string;
      originalPurchasePrice: number;
      simulatedPurchasePrice: number;
      originalCostPerBaseUnit: number;
      simulatedCostPerBaseUnit: number;
      percentChange: number;
    }>;
  };
  recipeComparisons: SimulatedRecipeComparison[];
}

export interface OrderItemRecord {
  id: string;
  recipeId: string;
  recipeName: string;
  quantity: number;
  pricePerUnit: number;
  costPerUnit: number;
  subtotal: number;
  profit: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  tableNumber: string;
  orderType: string;
  totalAmount: number;
  totalCost: number;
  totalProfit: number;
  foodCostPercentage: number;
  status: string;
  kdsStatus?: KdsStatus;
  createdAt: string;
  items: OrderItemRecord[];
}

export interface InsufficientIngredientDetail {
  ingredientId: string;
  name: string;
  availableStock: number;
  requiredStock: number;
  unit: string;
}

export type KdsStatus = "COOKING" | "READY" | "SERVED";

export interface KdsTicketItem {
  recipeId: string;
  recipeName: string;
  category?: string;
  quantity: number;
  note?: string;
}

export interface KdsTicket {
  id: string;
  orderId?: string;
  orderNumber: string;
  tableNumber: string;
  orderType: string;
  createdAt: string;
  status: KdsStatus;
  items: KdsTicketItem[];
}

export interface HealthStatus {
  success: boolean;
  status: string;
  database: string;
  driver: string;
  service: string;
  version?: string;
  wsClients?: number;
}
