import React from "react";
import { ActionsMenu } from "../../common/ActionsMenu";

export function PatientActionsMenu({items}: Pick<React.ComponentProps<typeof ActionsMenu>, "items">) {
  return <ActionsMenu items={items} context="del paciente"/>;
}
