from enum import Enum


class IncompatibleUnitError(ValueError):
    """Raised when attempting to convert between incompatible physical dimensions."""


class UnitType(str, Enum):
    MASS = "mass"  # Base unit: gram (g)
    VOLUME = "volume"  # Base unit: milliliter (ml)
    COUNT = "count"  # Base unit: pieces (pcs)
    CONTAINER = "container"  # Distinct package units (pack, can, bottle) — only match identical unit
    UNKNOWN = "unknown"


class UnitConverter:
    MASS_TO_GRAM: dict[str, float] = {
        "g": 1.0,
        "gram": 1.0,
        "grams": 1.0,
        "kg": 1000.0,
        "kilogram": 1000.0,
        "kilograms": 1000.0,
        "mg": 0.001,
        "milligram": 0.001,
        "oz": 28.3495,
        "ounce": 28.3495,
        "lb": 453.592,
        "pound": 453.592,
    }

    VOLUME_TO_ML: dict[str, float] = {
        "ml": 1.0,
        "milliliter": 1.0,
        "milliliters": 1.0,
        "l": 1000.0,
        "liter": 1000.0,
        "liters": 1000.0,
        "cl": 10.0,
        "centiliter": 10.0,
        "tsp": 5.0,
        "teaspoon": 5.0,
        "tbsp": 15.0,
        "tablespoon": 15.0,
        "cup": 240.0,
        "fl oz": 29.5735,
        "floz": 29.5735,
    }

    COUNT_TO_PCS: dict[str, float] = {
        "pcs": 1.0,
        "pc": 1.0,
        "piece": 1.0,
        "pieces": 1.0,
        "unit": 1.0,
        "units": 1.0,
        "egg": 1.0,
        "ฟอง": 1.0,
        "ชิ้น": 1.0,
        "slice": 1.0,
        "doz": 12.0,
        "dozen": 12.0,
    }

    CONTAINER_UNITS: set[str] = {
        "pack",
        "packs",
        "can",
        "cans",
        "bottle",
        "bottles",
        "box",
        "boxes",
        "jar",
        "jars",
    }

    @classmethod
    def _normalize_container(cls, unit: str) -> str:
        norm = unit.strip().lower()
        singular = {
            "packs": "pack",
            "cans": "can",
            "bottles": "bottle",
            "boxes": "box",
            "jars": "jar",
        }
        return singular.get(norm, norm)

    @classmethod
    def get_unit_type(cls, unit: str) -> UnitType:
        normalized = unit.strip().lower()
        if normalized in cls.MASS_TO_GRAM:
            return UnitType.MASS
        if normalized in cls.VOLUME_TO_ML:
            return UnitType.VOLUME
        if normalized in cls.COUNT_TO_PCS:
            return UnitType.COUNT
        if normalized in cls.CONTAINER_UNITS:
            return UnitType.CONTAINER
        return UnitType.UNKNOWN

    @classmethod
    def are_units_compatible(cls, from_unit: str, to_unit: str) -> bool:
        a = from_unit.strip().lower()
        b = to_unit.strip().lower()
        if not a or not b:
            return False
        if a == b:
            return True
        ta = cls.get_unit_type(a)
        tb = cls.get_unit_type(b)
        if ta == UnitType.CONTAINER and tb == UnitType.CONTAINER:
            return cls._normalize_container(a) == cls._normalize_container(b)
        if ta in (UnitType.MASS, UnitType.VOLUME, UnitType.COUNT) and ta == tb:
            return True
        return False

    @classmethod
    def get_base_unit_name(cls, unit: str) -> str:
        unit_type = cls.get_unit_type(unit)
        if unit_type == UnitType.MASS:
            return "g"
        if unit_type == UnitType.VOLUME:
            return "ml"
        if unit_type == UnitType.COUNT:
            return "pcs"
        if unit_type == UnitType.CONTAINER:
            return cls._normalize_container(unit)
        return unit.strip().lower()

    @classmethod
    def to_base_unit(cls, quantity: float, unit: str) -> float:
        qty = float(quantity)
        normalized = unit.strip().lower()
        if normalized in cls.MASS_TO_GRAM:
            return qty * cls.MASS_TO_GRAM[normalized]
        if normalized in cls.VOLUME_TO_ML:
            return qty * cls.VOLUME_TO_ML[normalized]
        if normalized in cls.COUNT_TO_PCS:
            return qty * cls.COUNT_TO_PCS[normalized]
        return qty

    @classmethod
    def convert(cls, quantity: float, from_unit: str, to_unit: str) -> float:
        qty = float(quantity)
        if not cls.are_units_compatible(from_unit, to_unit):
            raise IncompatibleUnitError(
                f"ไม่สามารถแปลงหน่วยข้ามประเภทได้: '{from_unit}' → '{to_unit}'"
            )
        if from_unit.strip().lower() == to_unit.strip().lower():
            return qty
        if cls.get_unit_type(from_unit) == UnitType.CONTAINER:
            return qty
        from_base = cls.to_base_unit(qty, from_unit)
        one_to_base = cls.to_base_unit(1.0, to_unit)
        if one_to_base > 0:
            return from_base / one_to_base
        return qty

    @classmethod
    def compute_cost_per_base_unit(
        cls, purchase_price: float, purchase_quantity: float, purchase_unit: str
    ) -> float:
        total_base = cls.to_base_unit(float(purchase_quantity), purchase_unit)
        if total_base <= 0:
            return 0.0
        return round(float(purchase_price) / total_base, 6)

    @classmethod
    def calculate_item_cost(
        cls,
        cost_per_base_unit: float,
        quantity_used: float,
        unit_used: str,
        yield_percent: float = 100.0,
    ) -> float:
        base_quantity = cls.to_base_unit(float(quantity_used), unit_used)
        nominal_cost = base_quantity * float(cost_per_base_unit)
        yp = float(yield_percent)
        effective_yield = (yp / 100.0) if yp > 0 else 1.0
        return nominal_cost / effective_yield

    @classmethod
    def calculate_raw_stock_required(
        cls,
        quantity_used: float,
        unit_used: str,
        stock_unit: str,
        yield_percent: float = 100.0,
    ) -> float:
        """
        Converts an edible-portion (EP) recipe quantity into the gross raw purchase
        stock (AP) physically consumed from inventory, accounting for trim/prep yield:
            AP = convert(EP, unit_used -> stock_unit) / (yield_percent / 100)
        """
        net_in_stock_unit = cls.convert(float(quantity_used), unit_used, stock_unit)
        yp = float(yield_percent)
        effective_yield = (yp / 100.0) if yp > 0 else 1.0
        return net_in_stock_unit / effective_yield
