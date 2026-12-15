import React from "react";
import { ConfigProvider } from "antd";
import { antdTheme, cssVars } from "./tokens";
import { QuotationDesignContext } from "./designContext";
import "./design.css";
import "./fields.css";
import "./layout.css";
import "./input-hover.css";
import "./input-floating-label.css";
import "./catalog-card.css";
import "./responsive.css";
import "./typography.css";

export const QuotationDesignProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ConfigProvider theme={antdTheme} select={{ classNames: { popup: { root: "q-select-popup" } } }}>
    <QuotationDesignContext.Provider value={true}>
      <div className="contents" style={cssVars}>
        {children}
      </div>
    </QuotationDesignContext.Provider>
  </ConfigProvider>
);
