import {
  ArrowDown, ArrowLeftRight, ArrowUp, Banknote, Bell, BellRing, BookOpen, Building2, Bus, Car, ChartPie, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleCheck, ClipboardPaste, Coffee, Coins, Dumbbell, Ellipsis, FolderPlus, Gamepad2, Gift, GraduationCap,
  HeartPulse, House, Inbox, Landmark, Link2, List, LogOut, MessageSquare, MoonStar, Package, PawPrint, Pencil, PiggyBank, Pill, Plane, Plus, Receipt,
  Repeat, ScrollText, Search, Settings, Shapes, Share, Shirt, ShoppingBasket, Smartphone, Sparkles, Target, Trash2,
  TrendingUp, Utensils, Wallet, Wifi, Wine, X, Zap, type LucideIcon,
} from "lucide-react";

/** DB 에 저장하는 아이콘 이름 -> 컴포넌트. 카테고리 아이콘 고르기에 쓰는 목록도 여기서. */
const MAP: Record<string, LucideIcon> = {
  "arrow-down": ArrowDown, bell: Bell, "bell-ring": BellRing, "moon-star": MoonStar, share: Share, "arrow-up": ArrowUp, "arrow-left-right": ArrowLeftRight, banknote: Banknote, "book-open": BookOpen,
  "building-2": Building2, bus: Bus, car: Car, "chart-pie": ChartPie, check: Check, "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft, "chevron-right": ChevronRight, "circle-check": CircleCheck, "clipboard-paste": ClipboardPaste, link: Link2, "message-square": MessageSquare, coffee: Coffee, coins: Coins,
  dumbbell: Dumbbell, ellipsis: Ellipsis, "folder-plus": FolderPlus, "gamepad-2": Gamepad2, gift: Gift,
  "graduation-cap": GraduationCap, "heart-pulse": HeartPulse, house: House, inbox: Inbox, landmark: Landmark, list: List,
  "log-out": LogOut, package: Package, "paw-print": PawPrint, pencil: Pencil, "piggy-bank": PiggyBank, pill: Pill,
  plane: Plane, plus: Plus, receipt: Receipt, repeat: Repeat, "scroll-text": ScrollText, search: Search,
  settings: Settings, shapes: Shapes, shirt: Shirt, "shopping-basket": ShoppingBasket, smartphone: Smartphone,
  sparkles: Sparkles, target: Target, "trash-2": Trash2, "trending-up": TrendingUp, utensils: Utensils, wallet: Wallet,
  wifi: Wifi, wine: Wine, x: X, zap: Zap,
};

/** 카테고리·자산 그룹 아이콘으로 고를 수 있는 것 */
export const PICKABLE_ICONS = [
  "utensils", "coffee", "shopping-basket", "bus", "car", "house", "building-2", "smartphone", "wifi", "zap",
  "repeat", "pill", "heart-pulse", "dumbbell", "shirt", "gift", "plane", "gamepad-2", "book-open", "graduation-cap",
  "wine", "paw-print", "receipt", "ellipsis", "wallet", "coins", "package", "landmark", "banknote", "piggy-bank",
  "trending-up", "scroll-text",
];

export const PICKABLE_COLORS = ["#3b5b8c", "#4d7fa8", "#3c7fbf", "#7a5fb0", "#c2703d", "#8a6040", "#3f8f6a", "#087a54", "#9a6a12", "#c8323a", "#6b7688"];

export function Icon({ name, className, strokeWidth }: { name: string; className?: string; strokeWidth?: number }) {
  const C = MAP[name] ?? Ellipsis;
  return <C className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/** 색 타일 안의 아이콘 */
export function IconTile({ name, color, small }: { name: string; color: string; small?: boolean }) {
  return (
    <span className={`ico${small ? " sm" : ""}`} style={{ "--c": color } as React.CSSProperties}>
      <Icon name={name} />
    </span>
  );
}
