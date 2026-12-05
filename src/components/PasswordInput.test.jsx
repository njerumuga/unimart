import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PasswordInput from "./PasswordInput";

test("toggles password visibility without submitting its form", () => {
  const handleSubmit = jest.fn((event) => event.preventDefault());

  render(
    <form onSubmit={handleSubmit}>
      <PasswordInput aria-label="Password" value="secret" onChange={() => {}} />
    </form>
  );

  const passwordInput = screen.getByLabelText("Password");
  expect(passwordInput.getAttribute("type")).toBe("password");

  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(passwordInput.getAttribute("type")).toBe("text");
  expect(screen.getByRole("button", { name: "Hide password" })).not.toBeNull();
  expect(handleSubmit).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(passwordInput.getAttribute("type")).toBe("password");
});
