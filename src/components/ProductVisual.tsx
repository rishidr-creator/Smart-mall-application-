import { useState } from 'react';
import { Cpu, Home, Package, ShoppingBag, Sparkles, Utensils } from 'lucide-react';

interface ProductVisualProps {
  imageUrl?: string;
  name: string;
  category: string;
  className?: string;
}

function CategoryGlyph({ category }: { category: string }) {
  const lower = category.toLowerCase();
  if (lower.includes('electron')) return <Cpu className="w-8 h-8 text-blue-600" />;
  if (lower.includes('home') || lower.includes('kitchen')) return <Home className="w-8 h-8 text-cyan-600" />;
  if (lower.includes('gourmet') || lower.includes('food') || lower.includes('pantry')) {
    return <Utensils className="w-8 h-8 text-navy-700" />;
  }
  if (lower.includes('apparel') || lower.includes('sport')) return <ShoppingBag className="w-8 h-8 text-blue-600" />;
  if (lower.includes('beauty')) return <Sparkles className="w-8 h-8 text-cyan-600" />;
  return <Package className="w-8 h-8 text-navy-700" />;
}

export function ProductVisual({ imageUrl, name, category, className = '' }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 via-blue-50/60 to-cyan-50/70 p-4 text-center ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center shadow-sm">
        <CategoryGlyph category={category} />
      </div>
      <span className="text-xs font-medium text-slate-500 line-clamp-1">{category}</span>
    </div>
  );
}
