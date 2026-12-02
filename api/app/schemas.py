from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class IngredientCreate(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=255)
    category: str = Field(default="Specialty", min_length=1, max_length=100)
    purchasePrice: float = Field(..., gt=0)
    purchaseQuantity: float = Field(default=1.0, gt=0)
    purchaseUnit: str = Field(default="kg", min_length=1, max_length=32)
    yieldPercent: float = Field(default=100.0, gt=0, le=100)
    currentStock: float = Field(default=0.0, ge=0)
    minStockAlert: float = Field(default=5.0, ge=0)
    shelfLifeDays: Optional[int] = Field(default=None, ge=1, le=730)
    supplier: str = Field(default="General Supplier", max_length=255)


class IngredientUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    category: Optional[str] = None
    purchasePrice: Optional[float] = Field(default=None, gt=0)
    purchaseQuantity: Optional[float] = Field(default=None, gt=0)
    purchaseUnit: Optional[str] = None
    yieldPercent: Optional[float] = Field(default=None, gt=0, le=100)
    currentStock: Optional[float] = Field(default=None, ge=0)
    minStockAlert: Optional[float] = Field(default=None, ge=0)
    shelfLifeDays: Optional[int] = Field(default=None, ge=1, le=730)
    supplier: Optional[str] = None


class IngredientRestock(BaseModel):
    amount: float = Field(..., gt=0)
    note: str = Field(default="เติมสต็อกเข้าคลัง", max_length=255)
    referenceCode: str = Field(default="RESTOCK", max_length=100)
    actorRole: str = Field(default="Manager", max_length=64)


class IngredientWaste(BaseModel):
    amount: float = Field(..., gt=0)
    note: str = Field(default="ตัดของเสีย/วัตถุดิบชำรุด", max_length=255)
    referenceCode: str = Field(default="WASTE-LOG", max_length=100)
    actorRole: str = Field(default="Manager", max_length=64)


class IngredientResponse(BaseModel):
    id: str
    name: str
    category: str
    purchasePrice: float
    purchaseQuantity: float
    purchaseUnit: str
    costPerBaseUnit: float
    yieldPercent: float
    currentStock: float
    minStockAlert: float
    shelfLifeDays: int
    supplier: str
    isLowStock: bool
    isCriticalStock: bool


class RecipeIngredientInput(BaseModel):
    ingredientId: str
    quantityUsed: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1, max_length=32)


class RecipeCreate(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=255)
    category: str = Field(default="Main Course", min_length=1, max_length=100)
    sellingPrice: float = Field(..., gt=0)
    targetCostPercent: float = Field(default=30.0, gt=0, le=100)
    unitsSoldMonthly: int = Field(default=100, ge=0)
    items: list[RecipeIngredientInput] = Field(default_factory=list)


class RecipeUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    sellingPrice: Optional[float] = Field(default=None, gt=0)
    targetCostPercent: Optional[float] = Field(default=None, gt=0, le=100)
    unitsSoldMonthly: Optional[int] = Field(default=None, ge=0)
    items: Optional[list[RecipeIngredientInput]] = None


class RecipeItemBreakdown(BaseModel):
    ingredientId: str
    name: str
    category: str
    quantityUsed: float
    unit: str
    costPerBaseUnit: float
    yieldPercent: float
    currentStock: float
    purchaseUnit: str
    itemCost: float
    percentageOfTotalCost: float


class RecipeResponse(BaseModel):
    id: str
    name: str
    category: str
    sellingPrice: float
    targetCostPercent: float
    unitsSoldMonthly: int
    totalCost: float
    foodCostPercentage: float
    contributionMargin: float
    suggestedPrice: float
    isOverTarget: bool
    status: Literal["EXCELLENT", "OPTIMAL", "CRITICAL"]
    maxPortionsAvailable: int
    canCook: bool
    items: list[RecipeItemBreakdown]


class CreateOrderItemInput(BaseModel):
    recipeId: str
    quantity: int = Field(..., gt=0)
    recipeName: Optional[str] = None
    pricePerUnit: Optional[float] = None
    note: Optional[str] = None


class CreateOrderInput(BaseModel):
    items: list[CreateOrderItemInput] = Field(..., min_length=1)
    orderNumber: Optional[str] = None
    tableNumber: str = Field(default="โต๊ะ 01")
    orderType: str = Field(default="ทานที่ร้าน (Dine-In)")


class OrderItemResponse(BaseModel):
    id: str
    recipeId: str
    recipeName: str
    quantity: int
    pricePerUnit: float
    costPerUnit: float
    subtotal: float
    profit: float


class OrderResponse(BaseModel):
    id: str
    orderNumber: str
    tableNumber: str
    orderType: str
    totalAmount: float
    totalCost: float
    totalProfit: float
    foodCostPercentage: float
    status: str
    kdsStatus: str = "COOKING"
    createdAt: datetime
    items: list[OrderItemResponse]


class PriceAdjustmentInput(BaseModel):
    ingredientId: str
    percentChange: Optional[float] = None
    absolutePriceChange: Optional[float] = None
    newPrice: Optional[float] = None


class SimulationRequest(BaseModel):
    adjustments: list[PriceAdjustmentInput] = Field(default_factory=list)
    targetCostThreshold: float = Field(default=35.0, gt=0, le=100)


class KdsStatusUpdate(BaseModel):
    status: Literal["COOKING", "READY", "SERVED"]
    orderNumber: Optional[str] = None


class LoginRequest(BaseModel):
    role: Literal["manager", "cashier", "kitchen"]
    pin: str = Field(..., min_length=4, max_length=12)


class VoidOrderInput(BaseModel):
    reason: str = Field(default="ลูกค้าขอยกเลิกรายการ", max_length=255)
    restoreStock: bool = Field(default=True)


class ReceivePurchaseOrderItem(BaseModel):
    ingredientId: str
    amount: float = Field(..., gt=0)


class ReceivePurchaseOrderInput(BaseModel):
    poNumber: str = Field(..., min_length=1, max_length=100)
    supplier: str = Field(default="General Supplier", max_length=255)
    note: str = Field(
        default="รับสินค้าตามใบสั่งซื้ออัตโนมัติ (Auto-PO)", max_length=255
    )
    items: list[ReceivePurchaseOrderItem] = Field(..., min_length=1)
