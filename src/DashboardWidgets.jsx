import React from "react";

// Sorting the actual elements keeps reading and keyboard order aligned with the layout.
export default function DashboardWidgets({ order, hidden, children }) {
  const items = new Map(
    React.Children.toArray(children).map((child) => [
      child.props["data-widget"],
      child,
    ]),
  );
  return (
    <div className="dashboard-widgets">
      {order.filter((id) => !hidden.includes(id)).map((id) => items.get(id))}
    </div>
  );
}
