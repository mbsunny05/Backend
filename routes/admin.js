const express = require('express')
const pool = require('../utils/db')
const result = require('../utils/result')
const bcrypt = require('bcrypt')

const router = express.Router()

function adminOnly(req, res) {
    if (!req.user || req.user.role !== 'admin') {
        res.send(result.createResult('Access denied: Admin only'))
        return false
    }
    return true
}

//---------------------------------------------------------
//DASHBOARD
//----------------------------------------------------------

//dashboard
router.get('/dashboard', (req, res) => {

    if (!adminOnly(req, res)) return

    const sql = `
        SELECT
            (SELECT COUNT(*) FROM classes) AS total_classes,
            (SELECT COUNT(*) FROM students) AS total_students,
            (SELECT COUNT(*) FROM users WHERE role = 'teacher') AS total_teachers,
            (SELECT COUNT(*) FROM subjects) AS total_subjects
    `

    pool.query(sql, (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        res.send(result.createResult(null, rows[0]))
    })
})



//-----------------------------------------------------------------------------------------
// ALL CLASSES RELATED APIS
//-----------------------------------------------------------------------------------------

//insert class
router.post('/class/add', (req, res) => {

    if (!adminOnly(req, res)) return

    const { class_name, section, class_teacher_id } = req.body

    // If no class teacher assigned, allow NULL
    if (!class_teacher_id) {
        const sql = `
            INSERT INTO classes (class_name, section, class_teacher_id)
            VALUES (?, ?, NULL)
        `
        return pool.query(sql, [class_name, section], (err, data) => {
            res.send(result.createResult(err, data))
        })
    }

    // 🔍 Step 1: Check employee role
    const roleCheckSql = `
        SELECT u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleCheckSql, [class_teacher_id], (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'teacher') {
            return res.send(
                result.createResult('Only teacher can be assigned as class teacher')
            )
        }

        // ✅ Step 2: Insert class
        const insertSql = `
            INSERT INTO classes (class_name, section, class_teacher_id)
            VALUES (?, ?, ?)
        `

        pool.query(
            insertSql,
            [class_name, section, class_teacher_id],
            (err, data) => {
                res.send(result.createResult(err, data))
            }
        )
    })
})

/* =====================================================
    GET ALL CLASSES
===================================================== */
router.get('/class/getAll', (req, res) => {

    if (!adminOnly(req, res)) return 

    const sql = `
        SELECT 
            c.class_id,
            c.class_name,
            c.section,
            c.class_teacher_id
        FROM classes c
        ORDER BY c.class_name, c.section
    `
    pool.query(sql, (err, data) => {
        res.send(result.createResult(err, data))
    })
})

/* =====================================================
   ASSIGN / CHANGE CLASS TEACHER (ADMIN)
===================================================== */
router.put('/class/assign-teacher', (req, res) => {

    if (!adminOnly(req, res)) return

    const { class_id, class_teacher_id } = req.body

    if (!class_id || !class_teacher_id) {
        return res.send(result.createResult('class_id and class_teacher_id required'))
    }

    // 🔍 Step 1: check employee role
    const roleCheckSql = `
        SELECT u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleCheckSql, [class_teacher_id], (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'teacher') {
            return res.send(
                result.createResult('Only teacher can be assigned as class teacher')
            )
        }

        // ✅ Step 2: update class
        const updateSql = `
            UPDATE classes
            SET class_teacher_id = ?
            WHERE class_id = ?
        `

        pool.query(updateSql, [class_teacher_id, class_id], (err, data) => {
            res.send(result.createResult(err, data))
        })
    })
})

//Get student count per class + section

router.get('/count/class-section', (req, res) => {

    if (!adminOnly(req, res)) return
    const sql = `
        SELECT 
            CONCAT(c.class_name, c.section) AS class_section,
            COUNT(s.student_id) AS total_students
        FROM classes c
        LEFT JOIN students s ON s.class_id = c.class_id
        GROUP BY c.class_name, c.section
        ORDER BY c.class_name, c.section
    `

    pool.query(sql, (err, rows) => {
        if (err) {
            return res.send(result.createResult(err))
        }

        const output = rows.map(r =>
            `class : ${r.class_section} : Total Student : ${r.total_students}`
        )

        res.send(result.createResult(null, output))
    })
})


//Get student count per class only

router.get('/count/class', (req, res) => {

    if (!adminOnly(req, res)) return
    const sql = `
        SELECT 
            c.class_name,
            COUNT(s.student_id) AS total_students
        FROM classes c
        LEFT JOIN students s ON s.class_id = c.class_id
        GROUP BY c.class_name
        ORDER BY c.class_name
    `

    pool.query(sql, (err, rows) => {
        if (err) {
            return res.send(result.createResult(err))
        }

        const output = rows.map(r =>
            `class : ${r.class_name} : Total Student : ${r.total_students}`
        )

        res.send(result.createResult(null, output))
    })
})

/* =====================================================
   GET FULL CLASS PROFILE
===================================================== */
router.get('/class-profile/:id', (req, res) => {

    if (!adminOnly(req, res)) return
    const sql = `
        SELECT 
        c.class_name,
        c.section,
        CONCAT_WS(' ', e.fname, e.lname) AS class_teacher,
        COUNT(s.student_id) AS total_students
        FROM classes c
        LEFT JOIN employees e ON c.class_teacher_id = e.employee_id
        LEFT JOIN students s ON c.class_id = s.class_id
        WHERE c.class_id = ?
        GROUP BY c.class_id;

    `
    pool.query(sql, [req.params.id], (err, data) => {
        res.send(result.createResult(err, data))
    })
})

//------------------------------------------------------------------------------
//TEACHER RELATED APIS
//------------------------------------------------------------------------------

//Edit teachers password

router.put('/teacher/change-password', async (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, new_password } = req.body

    if (!employee_id || !new_password) {
        return res.send(result.createResult('employee_id and new_password required'))
    }

    // 1️⃣ Check employee role
    const roleSql = `
        SELECT u.user_id, u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleSql, [employee_id], async (err, rows) => {
        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'teacher') {
            return res.send(
                result.createResult('Password can be changed only for teachers')
            )
        }

        // 2️⃣ Hash password
        const hashedPassword = await bcrypt.hash(new_password, 10)

        // 3️⃣ Update password
        const updateSql = `
            UPDATE users
            SET password = ?
            WHERE user_id = ?
        `

        pool.query(updateSql, [hashedPassword, rows[0].user_id], (err, data) => {
            res.send(result.createResult(err, 'Teacher password updated successfully'))
        })
    })
})

//Update Teacher Salary

router.put('/teacher/update-salary', (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, salary } = req.body

    if (!employee_id || !salary) {
        return res.send(result.createResult('employee_id and salary required'))
    }

    const roleCheckSql = `
        SELECT u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleCheckSql, [employee_id], (err, rows) => {

        if (err) return res.send(result.createResult(err))

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'teacher') {
            return res.send(
                result.createResult('Salary can be updated only for teachers')
            )
        }

        const updateSql = `
            UPDATE employees
            SET salary = ?
            WHERE employee_id = ?
        `

        pool.query(updateSql, [salary, employee_id], (err) => {
            res.send(
                result.createResult(err, 'Teacher salary updated successfully')
            )
        })
    })
})

//change teacher status

router.put('/teacher/change-status', (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, status } = req.body

    if (!employee_id || !['active','inactive'].includes(status)) {
        return res.send(result.createResult('Invalid input'))
    }

    const sql = `
        UPDATE users u
        JOIN employees e ON u.user_id = e.user_id
        SET u.status = ?
        WHERE e.employee_id = ? AND u.role = 'teacher'
    `

    pool.query(sql, [status, employee_id], (err, data) => {
        if (data.affectedRows === 0) {
            return res.send(result.createResult('Teacher not found'))
        }
        res.send(result.createResult(null, 'Teacher status updated'))
    })
})

//------------------------------------------------------------------------------
//Acountant RELATED APIS
//------------------------------------------------------------------------------

//Edit accountnt password

router.put('/accountant/change-password', async (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, new_password } = req.body

    if (!employee_id || !new_password) {
        return res.send(result.createResult('employee_id and new_password required'))
    }

    // 1️⃣ Check employee role
    const roleSql = `
        SELECT u.user_id, u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleSql, [employee_id], async (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'accountant') {
            return res.send(
                result.createResult('Password can be changed only for accountants')
            )
        }

        // 2️⃣ Hash new password
        const hashedPassword = await bcrypt.hash(new_password, 10)

        // 3️⃣ Update password
        const updateSql = `
            UPDATE users
            SET password = ?
            WHERE user_id = ?
        `

        pool.query(updateSql, [hashedPassword, rows[0].user_id], (err, data) => {
            res.send(
                result.createResult(err, 'Accountant password updated successfully')
            )
        })
    })
})

//update accountant salary 

router.put('/accountant/update-salary', (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, salary } = req.body

    if (!employee_id || !salary) {
        return res.send(result.createResult('employee_id and salary required'))
    }

    const roleCheckSql = `
        SELECT u.role
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE e.employee_id = ?
    `

    pool.query(roleCheckSql, [employee_id], (err, rows) => {

        if (err) return res.send(result.createResult(err))

        if (rows.length === 0) {
            return res.send(result.createResult('Invalid employee'))
        }

        if (rows[0].role !== 'accountant') {
            return res.send(
                result.createResult('Salary can be updated only for accountants')
            )
        }

        const updateSql = `
            UPDATE employees
            SET salary = ?
            WHERE employee_id = ?
        `

        pool.query(updateSql, [salary, employee_id], (err) => {
            res.send(
                result.createResult(err, 'Accountant salary updated successfully')
            )
        })
    })
})

//change accountant status

router.put('/accountant/change-status', (req, res) => {

    if (!adminOnly(req, res)) return

    const { employee_id, status } = req.body

    if (!employee_id || !['active','inactive'].includes(status)) {
        return res.send(result.createResult('Invalid input'))
    }

    const sql = `
        UPDATE users u
        JOIN employees e ON u.user_id = e.user_id
        SET u.status = ?
        WHERE e.employee_id = ? AND u.role = 'accountant'
    `

    pool.query(sql, [status, employee_id], (err, data) => {
        if (data.affectedRows === 0) {
            return res.send(result.createResult('Accountant not found'))
        }
        res.send(result.createResult(null, 'Accountant status updated'))
    })
})

//---------------------------------------------------------------------------
//Student Realated API
//---------------------------------------------------------------------------

//change password
router.put('/student/change-password', async (req, res) => {

    if (!adminOnly(req, res)) return

    const { student_id, new_password } = req.body

    if (!student_id || !new_password) {
        return res.send(
            result.createResult('student_id and new_password are required')
        )
    }

    // 1️⃣ Get student -> user
    const sql = `
        SELECT u.user_id, u.role
        FROM students s
        JOIN users u ON s.user_id = u.user_id
        WHERE s.student_id = ?
    `

    pool.query(sql, [student_id], async (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length === 0) {
            return res.send(
                result.createResult('Student login not found')
            )
        }

        if (rows[0].role !== 'student') {
            return res.send(
                result.createResult('Invalid student account')
            )
        }

        // 2️⃣ Hash password
        const hashedPassword = await bcrypt.hash(new_password, 10)

        // 3️⃣ Update password
        const updateSql = `
            UPDATE users
            SET password = ?
            WHERE user_id = ?
        `

        pool.query(updateSql, [hashedPassword, rows[0].user_id], (err) => {
            res.send(
                result.createResult(err, 'Student password updated successfully')
            )
        })
    })
})

//change roll_no and class_id

router.put('/student/change-class-roll', (req, res) => {

    if (!adminOnly(req, res)) return

    const { student_id, class_id, roll_no } = req.body

    if (!student_id || !class_id || !roll_no) {
        return res.send(
            result.createResult('student_id, class_id and roll_no are required')
        )
    }

    // 1️⃣ Check if roll_no already exists in target class
    const checkSql = `
        SELECT student_id
        FROM students
        WHERE class_id = ? AND roll_no = ? AND student_id <> ?
    `

    pool.query(checkSql, [class_id, roll_no, student_id], (err, rows) => {

        if (err) {
            return res.send(result.createResult(err))
        }

        if (rows.length > 0) {
            return res.send(
                result.createResult('Roll number already exists in this class')
            )
        }

        // 2️⃣ Update class & roll number
        const updateSql = `
            UPDATE students
            SET class_id = ?, roll_no = ?
            WHERE student_id = ?
        `

        pool.query(updateSql, [class_id, roll_no, student_id], (err, data) => {

            if (err) {
                return res.send(result.createResult(err))
            }

            if (data.affectedRows === 0) {
                return res.send(result.createResult('Student not found'))
            }

            res.send(
                result.createResult(null, 'Student class and roll number updated successfully')
            )
        })
    })
})


//change status
router.put('/student/change-status', (req, res) => {

    if (!adminOnly(req, res)) return

    const { student_id, status } = req.body

    if (!student_id || !['active','inactive'].includes(status)) {
        return res.send(result.createResult('Invalid input'))
    }

    const sql = `
        UPDATE users u
        JOIN students s ON u.user_id = s.user_id
        SET u.status = ?
        WHERE s.student_id = ?
    `

    pool.query(sql, [status, student_id], (err, data) => {

        if (data.affectedRows === 0) {
            return res.send(
                result.createResult('Student login not found or already inactive')
            )
        }

        res.send(result.createResult(null, 'Student status updated'))
    })
})

//-----------------------------------------------------------------------------------------------------------
//subject related ApIS
//-----------------------------------------------------------------------------------------------------------

/* =====================================================
    ADD SUBJECT (ADMIN) (add to class and teacher too)
    ===================================================== */
    router.post('/subject/add', (req, res) => {

        if (!adminOnly(req, res)) return
    
        const { subject_name, class_id, teacher_id } = req.body
    
        if (!subject_name || !class_id || !teacher_id) {
            return res.send(
                result.createResult('subject_name, class_id and teacher_id are required')
            )
        }
    
        // 1️⃣ Check teacher role
        const roleSql = `
            SELECT u.role
            FROM employees e
            JOIN users u ON e.user_id = u.user_id
            WHERE e.employee_id = ?
        `
    
        pool.query(roleSql, [teacher_id], (err, rows) => {
    
            if (err) return res.send(result.createResult(err))
    
            if (rows.length === 0) {
                return res.send(result.createResult('Invalid teacher'))
            }
    
            if (rows[0].role !== 'teacher') {
                return res.send(
                    result.createResult('Subject can be assigned only to a teacher')
                )
            }
    
            // 2️⃣ Check duplicate subject in same class
            const duplicateSql = `
                SELECT subject_id
                FROM subjects
                WHERE subject_name = ? AND class_id = ?
            `
    
            pool.query(duplicateSql, [subject_name, class_id], (err, rows) => {
    
                if (err) return res.send(result.createResult(err))
    
                if (rows.length > 0) {
                    return res.send(
                        result.createResult('This subject is already assigned to this class')
                    )
                }
    
                // 3️⃣ Insert subject
                const insertSql = `
                    INSERT INTO subjects (subject_name, class_id, teacher_id)
                    VALUES (?, ?, ?)
                `
    
                pool.query(
                    insertSql,
                    [subject_name, class_id, teacher_id],
                    (err) => {
                        if (err && err.code === 'ER_DUP_ENTRY') {
                            return res.send(
                                result.createResult('Duplicate subject for this class')
                            )
                        }
    
                        res.send(
                            result.createResult(null, 'Subject added successfully')
                        )
                    }
                )
            })
        })
    })
    
    //get all subject as per class

    router.get('/class/:class_id/subjects', (req, res) => {

        if (!adminOnly(req, res)) return
    
        const { class_id } = req.params
    
        if (!class_id) {
            return res.send(result.createResult('class_id is required'))
        }
    
        const sql = `
            SELECT 
                s.subject_id,
                s.subject_name,
                CONCAT_WS(' ', e.fname, e.lname) AS teacher_name
            FROM subjects s
            JOIN employees e ON s.teacher_id = e.employee_id
            WHERE s.class_id = ?
            ORDER BY s.subject_name
        `
    
        pool.query(sql, [class_id], (err, data) => {
            res.send(result.createResult(err, data))
        })
    })    

    //subject info by id

    router.get('/subject/:subject_id', (req, res) => {

        if (!adminOnly(req, res)) return
    
        const { subject_id } = req.params
    
        if (!subject_id) {
            return res.send(result.createResult('subject_id is required'))
        }
    
        const sql = `
            SELECT 
                s.subject_id,
                s.subject_name,
                c.class_name,
                c.section,
                CONCAT_WS(' ', e.fname, e.lname) AS teacher_name
            FROM subjects s
            JOIN classes c ON s.class_id = c.class_id
            JOIN employees e ON s.teacher_id = e.employee_id
            WHERE s.subject_id = ?
        `
    
        pool.query(sql, [subject_id], (err, data) => {
    
            if (err) {
                return res.send(result.createResult(err))
            }
    
            if (data.length === 0) {
                return res.send(result.createResult('Subject not found'))
            }
    
            res.send(result.createResult(null, data[0]))
        })
    })
    
    //change teacher for subject

    router.put('/subject/change-teacher', (req, res) => {

        if (!adminOnly(req, res)) return
    
        const { subject_id, teacher_id } = req.body
    
        if (!subject_id || !teacher_id) {
            return res.send(
                result.createResult('subject_id and teacher_id are required')
            )
        }
    
        // 1️⃣ Check teacher role
        const roleSql = `
            SELECT u.role
            FROM employees e
            JOIN users u ON e.user_id = u.user_id
            WHERE e.employee_id = ?
        `
    
        pool.query(roleSql, [teacher_id], (err, rows) => {
    
            if (err) {
                return res.send(result.createResult(err))
            }
    
            if (rows.length === 0) {
                return res.send(result.createResult('Invalid teacher'))
            }
    
            if (rows[0].role !== 'teacher') {
                return res.send(
                    result.createResult('Only teacher can be assigned to subject')
                )
            }
    
            // 2️⃣ Update subject teacher
            const updateSql = `
                UPDATE subjects
                SET teacher_id = ?
                WHERE subject_id = ?
            `
    
            pool.query(updateSql, [teacher_id, subject_id], (err, data) => {
    
                if (err) {
                    return res.send(result.createResult(err))
                }
    
                if (data.affectedRows === 0) {
                    return res.send(result.createResult('Subject not found'))
                }
    
                res.send(
                    result.createResult(null, 'Subject teacher updated successfully')
                )
            })
        })
    })

//=====================================================
// GET ALL TEACHERS (ADMIN)
//=====================================================
router.get('/teachers', (req, res) => {

    if (!adminOnly(req, res)) return

    const sql = `
        SELECT 
            e.employee_id,
            e.fname,
            e.mname,
            e.lname,
            e.salary,
            e.mobile,
            e.email,
            u.status
        FROM employees e
        JOIN users u ON e.user_id = u.user_id
        WHERE u.role = 'teacher'
        ORDER BY e.fname
    `

    pool.query(sql, (err, data) => {
        res.send(result.createResult(err, data))
    })
})

//=====================================================
// GET ALL STUDENTS (ADMIN)
//=====================================================
router.get('/students', (req, res) => {

    if (!adminOnly(req, res)) return

    const sql = `
        SELECT
            s.student_id,
            s.fname,
            s.mname,
            s.lname,
            s.roll_no,
            c.class_name,
            c.section,
            u.status
        FROM students s
        LEFT JOIN users u ON s.user_id = u.user_id
        JOIN classes c ON s.class_id = c.class_id
        ORDER BY c.class_name, c.section, s.roll_no
    `

    pool.query(sql, (err, data) => {
        res.send(result.createResult(err, data))
    })
})

    

module.exports = router
