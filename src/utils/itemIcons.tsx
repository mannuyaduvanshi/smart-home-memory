import React from 'react';
import { 
  Key, 
  Wrench, 
  Hammer, 
  FileText, 
  Smartphone, 
  Laptop, 
  Zap, 
  Pill, 
  Shirt, 
  Coffee, 
  Utensils, 
  BookOpen, 
  Coins, 
  Gem, 
  Package, 
  Sparkles, 
  Folder, 
  Camera, 
  Scissors, 
  Glasses, 
  Watch, 
  Tv, 
  Headphones, 
  ShoppingBag, 
  Flame, 
  HelpCircle 
} from 'lucide-react';

/**
 * Returns a small contextual icon and color theme for an item based on its name and path.
 */
export function getItemMicroIcon(name: string, locationPath: string[] = []): {
  icon: React.ReactNode;
  bgClass: string;
  textClass: string;
  borderClass: string;
  category: string;
} {
  const lower = (name + ' ' + locationPath.join(' ')).toLowerCase();

  // Keys & Locks
  if (lower.includes('key') || lower.includes('chabi') || lower.includes('lock') || lower.includes('tala')) {
    return {
      icon: <Key className="w-3 h-3" />,
      bgClass: 'bg-amber-50',
      textClass: 'text-amber-700',
      borderClass: 'border-amber-200',
      category: 'Key'
    };
  }

  // Tools & Hardware
  if (
    lower.includes('screw') || 
    lower.includes('screwdriver') || 
    lower.includes('tool') || 
    lower.includes('drill') || 
    lower.includes('plier') || 
    lower.includes('tape') || 
    lower.includes('nail') || 
    lower.includes('wrench')
  ) {
    return {
      icon: <Wrench className="w-3 h-3" />,
      bgClass: 'bg-blue-50',
      textClass: 'text-blue-700',
      borderClass: 'border-blue-200',
      category: 'Tool'
    };
  }

  if (lower.includes('hammer') || lower.includes('hathodi')) {
    return {
      icon: <Hammer className="w-3 h-3" />,
      bgClass: 'bg-slate-100',
      textClass: 'text-slate-800',
      borderClass: 'border-slate-300',
      category: 'Hardware'
    };
  }

  // Documents, Passports, Paperwork
  if (
    lower.includes('passport') || 
    lower.includes('doc') || 
    lower.includes('paper') || 
    lower.includes('file') || 
    lower.includes('certificate') || 
    lower.includes('card') || 
    lower.includes('licence') || 
    lower.includes('bill')
  ) {
    return {
      icon: <FileText className="w-3 h-3" />,
      bgClass: 'bg-emerald-50',
      textClass: 'text-emerald-700',
      borderClass: 'border-emerald-200',
      category: 'Document'
    };
  }

  // Electronics & Gadgets
  if (lower.includes('laptop') || lower.includes('macbook') || lower.includes('computer')) {
    return {
      icon: <Laptop className="w-3 h-3" />,
      bgClass: 'bg-indigo-50',
      textClass: 'text-indigo-700',
      borderClass: 'border-indigo-200',
      category: 'Tech'
    };
  }

  if (lower.includes('phone') || lower.includes('mobile') || lower.includes('iphone') || lower.includes('ipad') || lower.includes('tablet')) {
    return {
      icon: <Smartphone className="w-3 h-3" />,
      bgClass: 'bg-violet-50',
      textClass: 'text-violet-700',
      borderClass: 'border-violet-200',
      category: 'Phone'
    };
  }

  if (lower.includes('charge') || lower.includes('cable') || lower.includes('adapter') || lower.includes('battery') || lower.includes('wire') || lower.includes('plug')) {
    return {
      icon: <Zap className="w-3 h-3" />,
      bgClass: 'bg-yellow-50',
      textClass: 'text-yellow-800',
      borderClass: 'border-yellow-200',
      category: 'Power'
    };
  }

  if (lower.includes('headphone') || lower.includes('earphone') || lower.includes('airpod') || lower.includes('speaker') || lower.includes('audio')) {
    return {
      icon: <Headphones className="w-3 h-3" />,
      bgClass: 'bg-purple-50',
      textClass: 'text-purple-700',
      borderClass: 'border-purple-200',
      category: 'Audio'
    };
  }

  if (lower.includes('camera') || lower.includes('lens')) {
    return {
      icon: <Camera className="w-3 h-3" />,
      bgClass: 'bg-stone-100',
      textClass: 'text-stone-800',
      borderClass: 'border-stone-300',
      category: 'Camera'
    };
  }

  // Medicines & Health
  if (lower.includes('medicine') || lower.includes('pill') || lower.includes('tablet') || lower.includes('syrup') || lower.includes('bandage') || lower.includes('dawa') || lower.includes('medical')) {
    return {
      icon: <Pill className="w-3 h-3" />,
      bgClass: 'bg-rose-50',
      textClass: 'text-rose-700',
      borderClass: 'border-rose-200',
      category: 'Health'
    };
  }

  // Clothes & Wearables
  if (lower.includes('shirt') || lower.includes('pant') || lower.includes('cloth') || lower.includes('jacket') || lower.includes('dress') || lower.includes('kurta') || lower.includes('coat')) {
    return {
      icon: <Shirt className="w-3 h-3" />,
      bgClass: 'bg-teal-50',
      textClass: 'text-teal-700',
      borderClass: 'border-teal-200',
      category: 'Clothing'
    };
  }

  if (lower.includes('watch') || lower.includes('ghadi')) {
    return {
      icon: <Watch className="w-3 h-3" />,
      bgClass: 'bg-cyan-50',
      textClass: 'text-cyan-700',
      borderClass: 'border-cyan-200',
      category: 'Watch'
    };
  }

  if (lower.includes('glass') || lower.includes('spectacle') || lower.includes('chashma') || lower.includes('sunglass')) {
    return {
      icon: <Glasses className="w-3 h-3" />,
      bgClass: 'bg-sky-50',
      textClass: 'text-sky-700',
      borderClass: 'border-sky-200',
      category: 'Eyewear'
    };
  }

  // Kitchen, Food, Grocery
  if (lower.includes('tea') || lower.includes('chai') || lower.includes('coffee') || lower.includes('mug') || lower.includes('cup')) {
    return {
      icon: <Coffee className="w-3 h-3" />,
      bgClass: 'bg-amber-50',
      textClass: 'text-amber-800',
      borderClass: 'border-amber-200',
      category: 'Beverage'
    };
  }

  if (lower.includes('masala') || lower.includes('oil') || lower.includes('spice') || lower.includes('sugar') || lower.includes('snack') || lower.includes('food') || lower.includes('dish') || lower.includes('spoon') || lower.includes('knife')) {
    return {
      icon: <Utensils className="w-3 h-3" />,
      bgClass: 'bg-orange-50',
      textClass: 'text-orange-700',
      borderClass: 'border-orange-200',
      category: 'Kitchen'
    };
  }

  // Books & Stationery
  if (lower.includes('book') || lower.includes('diary') || lower.includes('novel') || lower.includes('notebook') || lower.includes('kitab') || lower.includes('pen') || lower.includes('pencil')) {
    return {
      icon: <BookOpen className="w-3 h-3" />,
      bgClass: 'bg-lime-50',
      textClass: 'text-lime-800',
      borderClass: 'border-lime-200',
      category: 'Book'
    };
  }

  // Valuables, Jewelry, Cash
  if (lower.includes('jewel') || lower.includes('gold') || lower.includes('silver') || lower.includes('diamond') || lower.includes('ring') || lower.includes('necklace')) {
    return {
      icon: <Gem className="w-3 h-3" />,
      bgClass: 'bg-emerald-50',
      textClass: 'text-emerald-800',
      borderClass: 'border-emerald-200',
      category: 'Valuable'
    };
  }

  if (lower.includes('cash') || lower.includes('money') || lower.includes('wallet') || lower.includes('currency') || lower.includes('coin')) {
    return {
      icon: <Coins className="w-3 h-3" />,
      bgClass: 'bg-emerald-100',
      textClass: 'text-emerald-900',
      borderClass: 'border-emerald-300',
      category: 'Finance'
    };
  }

  // Default Package / Item
  return {
    icon: <Package className="w-3 h-3" />,
    bgClass: 'bg-stone-50',
    textClass: 'text-stone-700',
    borderClass: 'border-stone-200',
    category: 'Item'
  };
}
