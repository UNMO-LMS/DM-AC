import { createContext } from "react";

/** True only inside the quotation form, so shared cards stay unchanged elsewhere. */
export const QuotationDesignContext = createContext(false);
