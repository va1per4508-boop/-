import React, { useContext, useId } from "react";
import { deviceFields, normalizeWorkspace } from "./workspace.js";

export const WorkspaceContext = React.createContext(normalizeWorkspace());
export const useWorkspace = () => useContext(WorkspaceContext);
const aliases = {
  "מספרים סידוריים": "serial",
  "מספר משלוח / תעודת משלוח": "batch",
  ברקוד: "barcode",
  "שיוך לחברה": "company",
  "שם הלקוח": "client",
  "תאריך סיום ניסיון": "trialUntil",
  "הערות לתנועה": "notes",
  "הערות משלוח": "notes",
};
export function fieldKey(label) {
  const text = typeof label === "string" ? label.replace(/\s*\*\s*$/, "") : "";
  return (
    aliases[text] ||
    Object.keys(deviceFields).find((key) => deviceFields[key] === text)
  );
}
export function ConfiguredField({
  label,
  children,
  fieldKey: explicitKey,
  className = "field",
}) {
  const ui = useWorkspace(),
    id = useId(),
    key = explicitKey || fieldKey(label);
  const custom = ui.fieldLabels[key],
    help = ui.fieldHelp[key];
  const originallyRequired = typeof label === "string" && label.includes("*");
  const required = ui.requiredFields.includes(key);
  return (
    <div className={className} data-field={key}>
      <label id={id}>
        {custom ? custom + (originallyRequired || required ? " *" : "") : label}
        {!custom && required && !originallyRequired ? " *" : ""}
      </label>
      {React.Children.map(children, (child) =>
        React.isValidElement(child) &&
        ["input", "select", "textarea"].includes(child.type)
          ? React.cloneElement(child, {
              "aria-labelledby":
                custom || !child.props["aria-label"] ? id : undefined,
              "aria-label": custom ? undefined : child.props["aria-label"],
              "aria-describedby": help ? id + "-help" : undefined,
              required: child.props.required || required,
            })
          : child,
      )}
      {help && (
        <small className="field-help" id={id + "-help"}>
          {help}
        </small>
      )}
    </div>
  );
}
export function OrderedFields({ children, className = "form-grid" }) {
  const { fieldOrder } = useWorkspace();
  const order = (child) => {
    const key = child.props?.fieldKey || fieldKey(child.props?.label);
    const index = fieldOrder.indexOf(key);
    return index < 0 ? 100 : index;
  };
  return (
    <div className={className}>
      {React.Children.toArray(children).sort((a, b) => order(a) - order(b))}
    </div>
  );
}
