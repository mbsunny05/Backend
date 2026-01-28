DROP DATABASE IF EXISTS school_management_db;
CREATE DATABASE school_management_db;
USE school_management_db;

-- USERS (AUTH + AUTHORIZATION)
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin','teacher','accountant','student') NOT NULL,
    status ENUM('active','inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) AUTO_INCREMENT = 1001;

-- EMPLOYEES (PROFILE ONLY)
CREATE TABLE employees (
    employee_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    fname VARCHAR(50) NOT NULL,
    mname VARCHAR(50),
    lname VARCHAR(50),
    reg_no VARCHAR(20) UNIQUE NOT NULL,
    image VARCHAR(150),
    address VARCHAR(200),
    joining_date DATE NOT NULL,
    gender ENUM('Male','Female','Other'),
    salary DECIMAL(10,2),
    mobile VARCHAR(15) UNIQUE,
    email VARCHAR(100) UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) AUTO_INCREMENT = 2001;

-- CLASSES
CREATE TABLE classes (
    class_id INT AUTO_INCREMENT PRIMARY KEY,
    class_name VARCHAR(20) NOT NULL,
    section VARCHAR(10) NOT NULL,
    class_teacher_id INT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- 🔒 UNIQUE constraint
    UNIQUE KEY uq_class_section (class_name, section),

    FOREIGN KEY (class_teacher_id)
        REFERENCES employees(employee_id)
        ON DELETE SET NULL
)AUTO_INCREMENT = 3001;

ALTER TABLE classes
ADD CONSTRAINT uq_class_teacher
UNIQUE (class_teacher_id);

-- STUDENTS (NO ROLE, LOGIN OPTIONAL)
CREATE TABLE students (
    student_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    class_id INT NOT NULL,
    roll_no INT NOT NULL,
    reg_no VARCHAR(20) UNIQUE NOT NULL,
    fname VARCHAR(50) NOT NULL,
    mname VARCHAR(50),
    lname VARCHAR(50),
    mother_name VARCHAR(50),
    image VARCHAR(150),
    email VARCHAR(100) UNIQUE,
    address VARCHAR(200),
    dob DATE,
    admission_date DATE NOT NULL,
    gender ENUM('Male','Female','Other'),
    mobile VARCHAR(15) UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE (class_id, roll_no),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE SET NULL,
    FOREIGN KEY (class_id)
        REFERENCES classes(class_id)
        ON DELETE CASCADE
) AUTO_INCREMENT = 501;

ALTER TABLE students
ADD CONSTRAINT uq_class_roll
UNIQUE (class_id, roll_no);

-- SUBJECTS
CREATE TABLE subjects (
    subject_id INT AUTO_INCREMENT PRIMARY KEY,
    subject_name VARCHAR(50) NOT NULL,
    class_id INT NOT NULL,
    teacher_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (class_id)
        REFERENCES classes(class_id)
        ON DELETE CASCADE,
    FOREIGN KEY (teacher_id)
        REFERENCES employees(employee_id)
        ON DELETE CASCADE
) AUTO_INCREMENT = 5001;

-- ATTENDANCE
CREATE TABLE attendance_students (
    attendance_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('Present','Absent') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, attendance_date),
    FOREIGN KEY (student_id)
        REFERENCES students(student_id)
        ON DELETE CASCADE
) AUTO_INCREMENT = 6001;

-- FEE CATEGORIES
CREATE TABLE fee_categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(50) NOT NULL,
    amount DECIMAL(10,2) NOT NULL
) AUTO_INCREMENT = 7001;

-- FEES
CREATE TABLE fees (
    fee_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    category_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    fee_month TINYINT NOT NULL,
    fee_year SMALLINT NOT NULL,
    payment_date DATE,
    receipt_no VARCHAR(50) UNIQUE,
    status ENUM('Paid','Pending','Overdue') DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id)
        REFERENCES students(student_id)
        ON DELETE CASCADE,
    FOREIGN KEY (category_id)
        REFERENCES fee_categories(category_id),
    UNIQUE (student_id, category_id, fee_month, fee_year)
) AUTO_INCREMENT = 8001;

-- MARKS (EXAM-AWARE)
CREATE TABLE marks (
    mark_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    subject_id INT NOT NULL,
    exam_name VARCHAR(50) NOT NULL,
    marks_obtained DECIMAL(5,2),
    max_marks DECIMAL(5,2),
    grade VARCHAR(5),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, subject_id, exam_name),
    FOREIGN KEY (student_id)
        REFERENCES students(student_id)
        ON DELETE CASCADE,
    FOREIGN KEY (subject_id)
        REFERENCES subjects(subject_id)
        ON DELETE CASCADE
) AUTO_INCREMENT = 9001;

-- INDEXES
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_students_user ON students(user_id);
CREATE INDEX idx_employees_user ON employees(user_id);
CREATE INDEX idx_fees_student ON fees(student_id);
