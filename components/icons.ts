import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Funnel,
  Plus,
  Search,
  Upload,
  UserPlus,
  X,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  Clock3,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  ListChecks,
  Settings,
  ShieldCheck,
  Timer,
  Users,
  type LucideIcon,
} from 'lucide-react';

export const navigationIcons = {
  today: LayoutDashboard,
  attendance: Clock3,
  tasks: ListChecks,
  leave: CalendarDays,
  timesheets: Timer,
  team: Users,
  reports: ChartNoAxesCombined,
  notifications: Bell,
  admin: Settings,
  organization: Building2,
  security: ShieldCheck,
  audit: History,
  railCollapse: PanelLeftClose,
  railExpand: PanelLeftOpen,
} as const satisfies Record<string, LucideIcon>;

export const actionIcons = {
  back: ArrowLeft,
  previous: ChevronLeft,
  next: ChevronRight,
  filters: Funnel,
  search: Search,
  close: X,
  create: Plus,
  invite: UserPlus,
  upload: Upload,
  download: Download,
} as const satisfies Record<string, LucideIcon>;

export const iconSize = { inline: 16, navigation: 20, action: 24 } as const;

export const iconStrokeWidth = 1.75;
