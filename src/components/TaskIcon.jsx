import {
  BedDouble, BookOpen, BriefcaseBusiness, CalendarCheck2, Car, ChefHat,
  CircleDollarSign, ClipboardList, Dumbbell, GraduationCap, HeartHandshake,
  HeartPulse, Home, Laptop, Mail, MoonStar, NotebookPen, Paintbrush, Phone,
  Pill, Plane, ShoppingCart, ShowerHead, Sparkles, Users, Utensils, WashingMachine,
} from "lucide-react";

const icons = {
  prayer: MoonStar, quran: BookOpen, fitness: Dumbbell, meal: Utensils,
  shower: ShowerHead, book: BookOpen, study: GraduationCap, home: Home,
  cleaning: Sparkles, laundry: WashingMachine, cooking: ChefHat,
  work: BriefcaseBusiness, coding: Laptop, meeting: Users, email: Mail,
  call: Phone, shopping: ShoppingCart, commute: Car, travel: Plane,
  health: HeartPulse, medicine: Pill, sleep: BedDouble, family: HeartHandshake,
  finance: CircleDollarSign, writing: NotebookPen, creative: Paintbrush,
  appointment: CalendarCheck2, task: ClipboardList,
};

export default function TaskIcon({ icon, size = 18 }) {
  const Icon = icons[icon] || ClipboardList;
  return <Icon size={size} aria-hidden="true" />;
}
