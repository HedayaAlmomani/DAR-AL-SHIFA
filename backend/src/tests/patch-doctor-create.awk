BEGIN { in_data = 0; bracket_count = 0 }
/prisma\.doctor\.create\(\{/ {
    print "const clinicId = await getDefaultClinicId();"
    print "const doctor = await prisma.doctor.create({"
    in_data = 1
    bracket_count = 1
    next
}
in_data && /^\s*}$/ {
    bracket_count--
    if (bracket_count == 0) {
        print "        clinicId,"
        print "      },"
        print "    });"
        in_data = 0
        next
    }
}
{ print }
