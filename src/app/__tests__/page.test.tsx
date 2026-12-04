import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "../page";

describe("HomePage smoke test", () => {
  it("renders the dashboard heading inside a main landmark", () => {
    render(<HomePage />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /intelligent inventory dashboard/i }),
    ).toBeInTheDocument();
  });
});
