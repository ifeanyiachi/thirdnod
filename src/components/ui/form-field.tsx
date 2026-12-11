import { Field as FieldPrimitive } from "@base-ui/react/field"

import { cn } from "@/lib/utils"
import { labelVariants } from "@/components/ui/label"

// FormField wires label ↔ control ↔ error/description association automatically
// via Base UI Field (htmlFor + aria-describedby + aria-invalid). Usage:
//
//   <FormField invalid={!!error}>
//     <FormLabel>Email</FormLabel>
//     <FormControl render={<Input type="email" />} />
//     <FormDescription>We never share it.</FormDescription>
//     {error && <FormError>{error}</FormError>}
//   </FormField>

function FormField({ className, ...props }: FieldPrimitive.Root.Props) {
  return (
    <FieldPrimitive.Root
      data-slot="form-field"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  )
}

function FormLabel({ className, ...props }: FieldPrimitive.Label.Props) {
  return (
    <FieldPrimitive.Label
      data-slot="form-label"
      className={cn(labelVariants({ variant: "default" }), className)}
      {...props}
    />
  )
}

function FormControl(props: FieldPrimitive.Control.Props) {
  return <FieldPrimitive.Control data-slot="form-control" {...props} />
}

function FormDescription({
  className,
  ...props
}: FieldPrimitive.Description.Props) {
  return (
    <FieldPrimitive.Description
      data-slot="form-description"
      className={cn("text-caption text-muted-foreground", className)}
      {...props}
    />
  )
}

function FormError({ className, match = true, ...props }: FieldPrimitive.Error.Props) {
  return (
    <FieldPrimitive.Error
      data-slot="form-error"
      match={match}
      className={cn("text-caption text-destructive", className)}
      {...props}
    />
  )
}

export { FormField, FormLabel, FormControl, FormDescription, FormError }
