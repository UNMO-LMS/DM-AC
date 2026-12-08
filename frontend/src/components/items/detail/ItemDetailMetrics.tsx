import React from "react";
import { Package, UserCheck, Calculator, TrendingUp, Coins } from "lucide-react";

interface ItemDetailMetricsProps {
  onHand: number;
  available: number;
  inventoryLevel: number;
  demands: number;
  unitCost: number;
  age: number;
}

export const ItemDetailMetrics: React.FC<ItemDetailMetricsProps> = ({
  onHand,
  available,
  inventoryLevel,
  demands,
  unitCost,
  age,
}) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
      {/* On Hand */}
      <div className="bg-white border-t-[3px] border-t-[#A00000] border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-red-50 flex items-center justify-center text-[#A00000]">
          <Package className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{onHand}</div>
        <div className="text-sm font-medium text-gray-500">On Hand</div>
      </div>

      {/* Available */}
      <div className="bg-white border-t-[3px] border-t-green-500 border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-green-50 flex items-center justify-center text-green-500">
          <UserCheck className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{available}</div>
        <div className="text-sm font-medium text-gray-500">Available</div>
      </div>

      {/* Inventory Level */}
      <div className="bg-white border-t-[3px] border-t-orange-400 border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center text-orange-400">
          <Calculator className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{inventoryLevel}</div>
        <div className="text-sm font-medium text-gray-500">Inventory Level</div>
      </div>

      {/* Demands */}
      <div className="bg-white border-t-[3px] border-t-blue-500 border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-500">
          <TrendingUp className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{demands}</div>
        <div className="text-sm font-medium text-gray-500">Demands</div>
      </div>

      {/* Inventory Unit Cost */}
      <div className="bg-white border-t-[3px] border-t-purple-600 border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
          <Coins className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{unitCost.toFixed(2)}</div>
        <div className="text-sm font-medium text-gray-500">Inventory Unit Cost</div>
      </div>

      {/* Age */}
      <div className="bg-white border-t-[3px] border-t-teal-500 border border-gray-200 rounded-xl p-4 flex flex-col justify-center relative shadow-sm">
        <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-teal-50 flex items-center justify-center text-teal-500">
          <Calculator className="w-4 h-4" />
        </div>
        <div className="text-[22px] font-bold text-gray-900 mb-1 leading-none">{age}</div>
        <div className="text-sm font-medium text-gray-500">Age</div>
      </div>
    </div>
  );
};
