import React from 'react';

export default function ProductCardSkeleton() {
  return (
    <div className="bg-[#EFEDE8]/30 border border-[#D8D6D1] p-4 flex flex-col justify-between space-y-4 animate-pulse">
      {/* Image Skeleton */}
      <div className="aspect-[3/4] bg-[#D8D6D1]/60 w-full relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
      </div>

      {/* Details Skeleton */}
      <div className="space-y-3 pt-2">
        <div className="h-2.5 bg-[#D8D6D1] w-1/3 rounded" />
        <div className="h-3.5 bg-[#D8D6D1] w-4/5 rounded" />
        <div className="flex justify-between items-center pt-2">
          <div className="h-3 bg-[#D8D6D1] w-1/4 rounded" />
          <div className="h-3 bg-[#D8D6D1] w-1/5 rounded" />
        </div>
      </div>
    </div>
  );
}
