

const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
app.use(express.json());

const DB_NAME = 'retail_store';
const PORT =  3000;

const config = {
    host:'localhost',
    user:'root',
    password:'',
    port: 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

let pool;

// =====================================
// 1. DATABASE CONNECTION AND TABLES
// =====================================

async function initializeDatabase() {

    const connection = await mysql.createConnection({
        host: config.host,
        user: config.user,
        password: config.password,
        port: config.port
    });

    await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``
    );

    await connection.end();

    pool = mysql.createPool({
        ...config,
        database: DB_NAME
    });

    // Suppliers Table
    await pool.query(`
        CREATE TABLE IF NOT EXISTS Suppliers (
            SupplierID INT AUTO_INCREMENT PRIMARY KEY,
            SupplierName VARCHAR(255) NOT NULL,
            ContactNumber VARCHAR(15)
        )
    `);

    // Products Table
    await pool.query(`
        CREATE TABLE IF NOT EXISTS Products (
            ProductID INT AUTO_INCREMENT PRIMARY KEY,
            ProductName VARCHAR(255),
            Price DECIMAL(10,2) NOT NULL,
            StockQuantity INT NOT NULL,
            SupplierID INT NOT NULL,
            FOREIGN KEY (SupplierID)
            REFERENCES Suppliers(SupplierID)
        )
    `);

    // Sales Table
    await pool.query(`
        CREATE TABLE IF NOT EXISTS Sales (
            SaleID INT AUTO_INCREMENT PRIMARY KEY,
            ProductID INT NOT NULL,
            QuantitySold INT NOT NULL,
            SaleDate DATE NOT NULL,
            FOREIGN KEY (ProductID)
            REFERENCES Products(ProductID)
        )
    `);

    console.log('Database and tables created successfully');
}

// =====================================
// 2. PRODUCTS CRUD
// =====================================

// Create Product
app.post('/products', async (req, res) => {
    try {
        const { ProductName, Price, StockQuantity, SupplierID } = req.body;

        const [result] = await pool.execute(
            `INSERT INTO Products
            (ProductName, Price, StockQuantity, SupplierID)
            VALUES (?, ?, ?, ?)`,
            [ProductName, Price, StockQuantity, SupplierID]
        );

        res.status(201).json({
            message: 'Product added',
            ProductID: result.insertId
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get All Products
app.get('/products', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM Products'
        );

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Product By ID
app.get('/products/:id', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            'SELECT * FROM Products WHERE ProductID = ?',
            [req.params.id]
        );

        if (rows.length === 0)
            return res.status(404).json({ message: 'Product not found' });

        res.json(rows[0]);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update Product
app.put('/products/:id', async (req, res) => {
    try {
        const { ProductName, Price, StockQuantity, SupplierID } = req.body;

        const [result] = await pool.execute(
            `UPDATE Products
            SET ProductName=?, Price=?, StockQuantity=?, SupplierID=?
            WHERE ProductID=?`,
            [ProductName, Price, StockQuantity, SupplierID, req.params.id]
        );

        if (result.affectedRows === 0)
            return res.status(404).json({ message: 'Product not found' });

        res.json({ message: 'Product updated' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete Product
app.delete('/products/:id', async (req, res) => {
    try {
        const [result] = await pool.execute(
            'DELETE FROM Products WHERE ProductID=?',
            [req.params.id]
        );

        if (result.affectedRows === 0)
            return res.status(404).json({ message: 'Product not found' });

        res.json({ message: 'Product deleted' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 3. SUPPLIERS CRUD
// =====================================

// Create Supplier
app.post('/suppliers', async (req, res) => {
    try {
        const { SupplierName, ContactNumber } = req.body;

        const [result] = await pool.execute(
            `INSERT INTO Suppliers
            (SupplierName, ContactNumber)
            VALUES (?, ?)`,
            [SupplierName, ContactNumber]
        );

        res.status(201).json({
            message: 'Supplier added',
            SupplierID: result.insertId
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get All Suppliers
app.get('/suppliers', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM Suppliers'
        );

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update Supplier
app.put('/suppliers/:id', async (req, res) => {
    try {
        const { SupplierName, ContactNumber } = req.body;

        const [result] = await pool.execute(
            `UPDATE Suppliers
            SET SupplierName=?, ContactNumber=?
            WHERE SupplierID=?`,
            [SupplierName, ContactNumber, req.params.id]
        );

        if (result.affectedRows === 0)
            return res.status(404).json({ message: 'Supplier not found' });

        res.json({ message: 'Supplier updated' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete Supplier
app.delete('/suppliers/:id', async (req, res) => {
    try {
        const [result] = await pool.execute(
            'DELETE FROM Suppliers WHERE SupplierID=?',
            [req.params.id]
        );

        if (result.affectedRows === 0)
            return res.status(404).json({ message: 'Supplier not found' });

        res.json({ message: 'Supplier deleted' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 4. SALES
// =====================================

// Record Sale
app.post('/sales', async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const { ProductID, QuantitySold, SaleDate } = req.body;

        await connection.beginTransaction();

        const [products] = await connection.execute(
            'SELECT StockQuantity FROM Products WHERE ProductID=? FOR UPDATE',
            [ProductID]
        );

        if (products.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Product not found' });
        }

        if (products[0].StockQuantity < QuantitySold) {
            await connection.rollback();
            return res.status(400).json({ message: 'Not enough stock' });
        }

        const [result] = await connection.execute(
            `INSERT INTO Sales
            (ProductID, QuantitySold, SaleDate)
            VALUES (?, ?, ?)`,
            [ProductID, QuantitySold, SaleDate]
        );

        await connection.execute(
            `UPDATE Products
            SET StockQuantity = StockQuantity - ?
            WHERE ProductID = ?`,
            [QuantitySold, ProductID]
        );

        await connection.commit();

        res.status(201).json({
            message: 'Sale recorded',
            SaleID: result.insertId
        });

    } catch (err) {
        await connection.rollback();
        res.status(500).json({ error: err.message });

    } finally {
        connection.release();
    }
});

// Get All Sales
app.get('/sales', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM Sales'
        );

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Sales For Specific Product
app.get('/products/:id/sales', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            'SELECT * FROM Sales WHERE ProductID=?',
            [req.params.id]
        );

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 5. DATABASE MODIFICATIONS
// =====================================

// Add Category Column
app.post('/admin/add-category', async (req, res) => {
    try {
        await pool.query(
            'ALTER TABLE Products ADD COLUMN Category VARCHAR(100)'
        );

        res.json({ message: 'Category column added' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Remove Category Column
app.delete('/admin/remove-category', async (req, res) => {
    try {
        await pool.query(
            'ALTER TABLE Products DROP COLUMN Category'
        );

        res.json({ message: 'Category column removed' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Change ContactNumber to VARCHAR(15)
app.put('/admin/change-contact-number', async (req, res) => {
    try {
        await pool.query(
            'ALTER TABLE Suppliers MODIFY ContactNumber VARCHAR(15)'
        );

        res.json({ message: 'ContactNumber changed to VARCHAR(15)' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Add NOT NULL to ProductName
app.put('/admin/product-name-not-null', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT COUNT(*) AS total FROM Products WHERE ProductName IS NULL'
        );

        if (rows[0].total > 0) {
            return res.status(400).json({
                message: 'Some products have NULL names. Update them first.'
            });
        }

        await pool.query(
            'ALTER TABLE Products MODIFY ProductName VARCHAR(255) NOT NULL'
        );

        res.json({ message: 'ProductName is now NOT NULL' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 6. INSERT REQUIRED DATA
// =====================================

app.post('/admin/insert-data', async (req, res) => {
    try {
        const [supplier] = await pool.execute(
            `INSERT INTO Suppliers (SupplierName, ContactNumber)
            VALUES (?, ?)`,
            ['FreshFoods', '01001234567']
        );

        const supplierID = supplier.insertId;

        const products = [
            ['Milk', 15.00, 50, supplierID],
            ['Bread', 10.00, 30, supplierID],
            ['Eggs', 20.00, 40, supplierID]
        ];

        for (const product of products) {
            await pool.execute(
                `INSERT INTO Products
                (ProductName, Price, StockQuantity, SupplierID)
                VALUES (?, ?, ?, ?)`,
                product
            );
        }

        const [milk] = await pool.execute(
            'SELECT ProductID FROM Products WHERE ProductName=? AND SupplierID=?',
            ['Milk', supplierID]
        );

        await pool.execute(
            `INSERT INTO Sales (ProductID, QuantitySold, SaleDate)
            VALUES (?, ?, ?)`,
            [milk[0].ProductID, 2, '2025-05-20']
        );

        res.json({ message: 'Sample data inserted successfully' });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 7. UPDATE BREAD PRICE
// =====================================

app.put('/admin/update-bread-price', async (req, res) => {
    try {
        const [result] = await pool.execute(
            'UPDATE Products SET Price=25.00 WHERE ProductName=?',
            ['Bread']
        );

        res.json({
            message: 'Bread price updated to 25.00',
            affectedRows: result.affectedRows
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 8. DELETE EGGS
// =====================================

app.delete('/admin/delete-eggs', async (req, res) => {
    try {
        const [result] = await pool.execute(
            'DELETE FROM Products WHERE ProductName=?',
            ['Eggs']
        );

        res.json({
            message: 'Eggs deleted',
            affectedRows: result.affectedRows
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 9. TOTAL QUANTITY SOLD
// =====================================

app.get('/reports/total-sold', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                Products.ProductName,
                COALESCE(SUM(Sales.QuantitySold), 0) AS TotalSold
            FROM Products
            LEFT JOIN Sales
            ON Products.ProductID = Sales.ProductID
            GROUP BY Products.ProductID, Products.ProductName
        `);

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 10. HIGHEST STOCK PRODUCT
// =====================================

app.get('/reports/highest-stock', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT * FROM Products
            ORDER BY StockQuantity DESC
            LIMIT 1
        `);

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 11. SUPPLIERS STARTING WITH F
// =====================================

app.get('/reports/suppliers-f', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT * FROM Suppliers
            WHERE SupplierName LIKE 'F%'
        `);

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 12. PRODUCTS NEVER SOLD
// =====================================

app.get('/reports/never-sold', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT Products.*
            FROM Products
            LEFT JOIN Sales
            ON Products.ProductID = Sales.ProductID
            WHERE Sales.SaleID IS NULL
        `);

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 13. SALES DETAILS USING JOIN
// =====================================

app.get('/reports/sales-details', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                Products.ProductName,
                Sales.QuantitySold,
                Sales.SaleDate
            FROM Sales
            INNER JOIN Products
            ON Sales.ProductID = Products.ProductID
        `);

        res.json(rows);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 14. CREATE MYSQL USER AND GRANT
// =====================================

app.post('/admin/create-manager', async (req, res) => {
    try {
        const password = process.env.STORE_MANAGER_PASSWORD;

        if (!password) {
            return res.status(400).json({
                message: 'Set STORE_MANAGER_PASSWORD in .env first'
            });
        }

        const escapedPassword = pool.escape(password);

        await pool.query(`
            CREATE USER IF NOT EXISTS 'store_manager'@'%'
            IDENTIFIED BY ${escapedPassword}
        `);

        await pool.query(`
            GRANT SELECT, INSERT, UPDATE
            ON \`${DB_NAME}\`.*
            TO 'store_manager'@'%'
        `);

        res.json({
            message: 'User created and permissions granted'
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 15. REVOKE UPDATE PERMISSION
// =====================================

app.post('/admin/revoke-update', async (req, res) => {
    try {
        await pool.query(`
            REVOKE UPDATE
            ON \`${DB_NAME}\`.*
            FROM 'store_manager'@'%'
        `);

        res.json({
            message: 'UPDATE permission revoked'
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// 16. GRANT DELETE ON SALES ONLY
// =====================================

app.post('/admin/grant-sales-delete', async (req, res) => {
    try {
        await pool.query(`
            GRANT DELETE
            ON \`${DB_NAME}\`.Sales
            TO 'store_manager'@'%'
        `);

        res.json({
            message: 'DELETE permission granted on Sales only'
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =====================================
// ERROR HANDLING
// =====================================

app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({
        error: err.message
    });
});

// =====================================
// START SERVER
// =====================================

initializeDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch(err => {
        console.error('Database initialization failed:', err);
        process.exit(1);
    });
