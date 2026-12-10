import React, { createContext, useContext } from "react";

const BomV2PickerContext = createContext(false);

export const BomV2PickerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BomV2PickerContext.Provider value={true}>{children}</BomV2PickerContext.Provider>
);

export function useBomV2Picker(): boolean {
  return useContext(BomV2PickerContext);
}
