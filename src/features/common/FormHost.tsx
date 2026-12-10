import type { ComponentType } from 'react'
import { useUi, type FormKind } from '@/store/uiStore'
import { PersonForm } from '@/features/people/forms/PersonForm'
import { AddRoleForm } from '@/features/people/forms/AddRoleForm'
import { EditPersonForm } from '@/features/people/forms/EditPersonForm'
import { OrganisationForm } from '@/features/people/forms/OrganisationForm'
import { SourceForm } from '@/features/waste/forms/SourceForm'
import { CollectionForm } from '@/features/waste/forms/CollectionForm'
import { CollectionRecordForm } from '@/features/waste/forms/CollectionRecordForm'
import { ReceptionForm } from '@/features/waste/forms/ReceptionForm'
import { BatchForm } from '@/features/production/forms/BatchForm'
import { BatchInputForm } from '@/features/production/forms/BatchInputForm'
import { BatchOutputForm } from '@/features/production/forms/BatchOutputForm'
import { InspectionForm } from '@/features/production/forms/InspectionForm'
import { OrderForm } from '@/features/inventory/forms/OrderForm'
import { PaymentForm } from '@/features/inventory/forms/PaymentForm'
import { DispatchForm } from '@/features/inventory/forms/DispatchForm'
import { DistributionForm } from '@/features/inventory/forms/DistributionForm'
import { TransferForm } from '@/features/inventory/forms/TransferForm'
import { PurchaseForm } from '@/features/inventory/forms/PurchaseForm'
import { WriteOffForm } from '@/features/inventory/forms/WriteOffForm'
import { ItemForm } from '@/features/admin/forms/ItemForm'
import { ProgrammeForm, LocationForm, VehicleForm } from '@/features/admin/forms/SettingsForms'

export interface FormProps {
  onClose: () => void
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Partial<Record<FormKind, ComponentType<any>>> = {
  person: PersonForm,
  addRole: AddRoleForm,
  editPerson: EditPersonForm,
  organisation: OrganisationForm,
  source: SourceForm,
  collection: CollectionForm,
  collectionRecord: CollectionRecordForm,
  reception: ReceptionForm,
  batch: BatchForm,
  batchInput: BatchInputForm,
  batchOutput: BatchOutputForm,
  inspection: InspectionForm,
  order: OrderForm,
  payment: PaymentForm,
  dispatch: DispatchForm,
  distribution: DistributionForm,
  transfer: TransferForm,
  purchase: PurchaseForm,
  writeOff: WriteOffForm,
  item: ItemForm,
  programme: ProgrammeForm,
  location: LocationForm,
  vehicle: VehicleForm,
}

/** Renders every open form. Forms can stack (e.g. register a customer from inside an order). */
export function FormHost() {
  const forms = useUi((s) => s.forms)
  const closeForm = useUi((s) => s.closeForm)
  return (
    <>
      {forms.map((f) => {
        const Comp = REGISTRY[f.kind]
        if (!Comp) return null
        return <Comp key={f.id} {...f.props} onClose={() => closeForm(f.id)} />
      })}
    </>
  )
}
