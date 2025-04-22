// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsumptionRoofForm } from "../../components/consumption-roof-form";

afterEach(cleanup);

const submit = () => fireEvent.submit(document.querySelector("form")!);

describe("ConsumptionRoofForm", () => {
  it("exige o consumo", () => {
    const onSubmit = vi.fn();
    render(<ConsumptionRoofForm onSubmit={onSubmit} />);
    submit();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envia o consumo médio, a ligação e o subgrupo", () => {
    const onSubmit = vi.fn();
    render(<ConsumptionRoofForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText("Consumo médio mensal (kWh)"), { target: { value: "350" } });
    fireEvent.change(screen.getByLabelText("Tipo de unidade"), { target: { value: "B3" } });
    submit();
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ monthlyConsumption: 350, subgroup: "B3", connectionType: "monofasico" }),
    );
  });

  it("recusa doze meses incompletos", () => {
    const onSubmit = vi.fn();
    render(<ConsumptionRoofForm onSubmit={onSubmit} />);
    fireEvent.change(document.querySelector("#month-0")!, { target: { value: "100" } });
    submit();
    expect(screen.getByText("Preencha os 12 meses.")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
