ALTER TABLE "User" ADD COLUMN "disabledAt" TIMESTAMP(3);

ALTER TABLE "IncidentResponder" DROP CONSTRAINT "IncidentResponder_userId_fkey";
ALTER TABLE "IncidentResponder"
    ADD CONSTRAINT "IncidentResponder_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
