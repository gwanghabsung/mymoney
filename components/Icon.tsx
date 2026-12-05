import {
  Apple, ArrowDown, ArrowLeftRight, ArrowUp, Baby, Bandage, Banknote, Bath, Bed, Beer, Bell, BellRing, Bike, Bitcoin, BookOpen, Briefcase,
  Building2, Bus, Cake, Calculator, Camera, Candy, Car, CarTaxiFront, Cat, ChartLine, ChartPie, Check, ChevronDown,
  ChevronLeft, ChevronRight, ChevronUp, CircleCheck, ClipboardPaste, Coffee, Coins, Cookie, CreditCard, CupSoda, Dices, Dog, Droplet, Drumstick, Dumbbell,
  Ellipsis, Film, Fish, Flame, Flower, FolderPlus, Fuel, Gamepad2, Gem, Gift, Glasses, GraduationCap, GripVertical, Hammer, HandCoins, Heart, HeartPulse, House,
  IceCreamCone, Inbox, Lamp, Landmark, Leaf, Link2, List, LogOut, Luggage, Martini, MessageSquare, MoonStar, Mountain, Music, Package, Palette,
  PawPrint, Pencil, PiggyBank, Pill, Pizza, Plane, Plus, Popcorn, Receipt, Repeat, Salad, Sandwich, Scissors, ScrollText, Search, Settings, Shapes,
  Menu, Share, Shirt, ShoppingBasket, ShoppingCart, Smartphone, Sofa, Soup, Sparkles, Sprout, Star, Stethoscope, Store, Syringe, Target, Tent, Ticket,
  TrainFront, Trash2, TreePine, TrendingUp, Trophy, User, Users, Utensils, Vault, Wallet, WashingMachine, Wifi, Wine, X, Zap, type LucideIcon,
} from "lucide-react";

/** DB 에 저장하는 아이콘 이름 -> 컴포넌트. 카테고리 아이콘 고르기에 쓰는 목록도 여기서. */
const MAP: Record<string, LucideIcon> = {
  "arrow-down": ArrowDown, bell: Bell, "bell-ring": BellRing, "moon-star": MoonStar, share: Share, "arrow-up": ArrowUp, "arrow-left-right": ArrowLeftRight, banknote: Banknote, "book-open": BookOpen,
  "building-2": Building2, bus: Bus, car: Car, "chart-pie": ChartPie, check: Check, "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft, "chevron-right": ChevronRight, "chevron-up": ChevronUp, "circle-check": CircleCheck, "clipboard-paste": ClipboardPaste, link: Link2, "message-square": MessageSquare, coffee: Coffee, coins: Coins,
  dumbbell: Dumbbell, ellipsis: Ellipsis, "folder-plus": FolderPlus, "gamepad-2": Gamepad2, gift: Gift,
  "graduation-cap": GraduationCap, "heart-pulse": HeartPulse, house: House, inbox: Inbox, landmark: Landmark, list: List,
  "log-out": LogOut, package: Package, "paw-print": PawPrint, pencil: Pencil, "piggy-bank": PiggyBank, pill: Pill,
  plane: Plane, plus: Plus, receipt: Receipt, repeat: Repeat, "scroll-text": ScrollText, search: Search,
  settings: Settings, shapes: Shapes, shirt: Shirt, "shopping-basket": ShoppingBasket, smartphone: Smartphone,
  sparkles: Sparkles, target: Target, "trash-2": Trash2, user: User, "trending-up": TrendingUp, utensils: Utensils, wallet: Wallet,
  wifi: Wifi, wine: Wine, menu: Menu, x: X, zap: Zap,
  // 더 고를 수 있게 넓힌 것들
  apple: Apple, baby: Baby, bandage: Bandage, bath: Bath, bed: Bed, beer: Beer, bike: Bike, bitcoin: Bitcoin, briefcase: Briefcase,
  cake: Cake, calculator: Calculator, camera: Camera, candy: Candy, "car-taxi-front": CarTaxiFront, cat: Cat, "chart-line": ChartLine,
  cookie: Cookie, "credit-card": CreditCard, "cup-soda": CupSoda, dices: Dices, dog: Dog, droplet: Droplet, drumstick: Drumstick,
  film: Film, fish: Fish, flame: Flame, flower: Flower, fuel: Fuel, gem: Gem, glasses: Glasses, "grip-vertical": GripVertical, hammer: Hammer, "hand-coins": HandCoins, heart: Heart,
  "ice-cream-cone": IceCreamCone, lamp: Lamp, leaf: Leaf, luggage: Luggage, martini: Martini, mountain: Mountain, music: Music,
  palette: Palette, pizza: Pizza, popcorn: Popcorn, salad: Salad, sandwich: Sandwich, scissors: Scissors, "shopping-cart": ShoppingCart,
  sofa: Sofa, soup: Soup, sprout: Sprout, star: Star, stethoscope: Stethoscope, store: Store, syringe: Syringe, tent: Tent, ticket: Ticket,
  "train-front": TrainFront, "tree-pine": TreePine, trophy: Trophy, users: Users, vault: Vault, "washing-machine": WashingMachine,
};

/** 처음에 보여 주는 세 줄. 가장 자주 쓸 만한 것들 */
export const COMMON_ICONS = [
  "utensils", "coffee", "shopping-basket", "bus", "car", "house",
  "building-2", "smartphone", "zap", "repeat", "pill", "shirt",
  "wallet", "landmark", "coins", "piggy-bank", "trending-up", "ellipsis",
];

/** 카테고리·자산 그룹 아이콘으로 고를 수 있는 것 */
export const PICKABLE_ICONS = [
  // 먹는 것
  "utensils", "coffee", "pizza", "soup", "drumstick", "sandwich", "salad", "fish", "cake", "ice-cream-cone",
  "cookie", "candy", "apple", "cup-soda", "beer", "wine", "martini",
  // 사는 것 · 집
  "shopping-basket", "shopping-cart", "shirt", "gift", "house", "building-2", "sofa", "bed", "lamp", "bath",
  "washing-machine", "hammer", "droplet", "zap", "wifi", "smartphone",
  // 다니는 것
  "bus", "car", "car-taxi-front", "train-front", "bike", "fuel", "plane", "luggage", "tent", "mountain",
  // 몸 · 돌봄
  "pill", "heart-pulse", "stethoscope", "syringe", "bandage", "glasses", "scissors", "dumbbell", "baby", "heart",
  // 노는 것 · 배우는 것
  "gamepad-2", "music", "film", "camera", "palette", "ticket", "popcorn", "trophy", "dices", "book-open",
  "graduation-cap", "star",
  // 자연 · 반려
  "flower", "leaf", "sprout", "tree-pine", "cat", "dog", "paw-print",
  // 돈 · 일
  "wallet", "coins", "banknote", "credit-card", "piggy-bank", "landmark", "vault", "hand-coins", "bitcoin",
  "trending-up", "chart-line", "calculator", "briefcase", "store", "package", "receipt", "scroll-text", "gem",
  "repeat", "users", "ellipsis",
];

export const PICKABLE_COLORS = [
  "#3b5b8c", "#4d7fa8", "#3c7fbf", "#0e6f9e", "#0f7d8c", "#4a4fa8", "#7a5fb0", "#8a3fa8", "#9a3f72", "#b8456b",
  "#c8323a", "#c2703d", "#a8530f", "#8a6040", "#9a6a12", "#6b7a2f", "#3f8f6a", "#087a54", "#5a5f7a", "#6b7688",
];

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
